// Lookups Synsbasen bills per call are changes that cost money; private persons in liens only through their own tool;
// image addresses only on Synsbasen's own domain.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSynsbasenGateway, MAX_BILLED_LOOKUPS_PER_CALL, synsbasenToolCatalog } from '../src/gateway.js';
import { runInCallScope } from '../src/synsbasen/policy.js';
import { isSynsbasenImageUrl, withoutPersonData, withSafeImageUrls } from '../src/synsbasen/sanitize.js';
import { executeTool, findTool, SYNSBASEN_TOOLS, type RedactingClient } from '../src/tools/synsbasen.js';
import { BASE, connect, makeClient, stubFetch, texts, type Stub } from './helpers.js';

const originalEnv = { ...process.env };
beforeEach(() => {
  for (const name of Object.keys(process.env)) {
    if (name.startsWith('SYNSBASEN_')) delete process.env[name];
  }
});
afterEach(() => {
  process.env = { ...originalEnv };
});

const KEY = 'tttt-gggg-wwww-vvvv-1';

function hosted(routes: Record<string, Stub>, audit?: (record: Record<string, unknown>) => void | Promise<void>) {
  const fetchImpl = stubFetch(routes);
  const gw = createSynsbasenGateway({
    apiKey: KEY,
    baseUrl: BASE,
    fetchImpl: fetchImpl as unknown as typeof fetch,
    policy: audit ? { audit } : {},
  });
  return { gw, fetchImpl };
}

const BILLED = [
  'get_dealer_plate',
  'get_vehicle_dmr_data',
  'get_vehicle_liens',
  'get_vehicle_liens_with_persons',
  'get_vehicle_valuation',
  'identify_vehicle_from_image',
];

describe('lookups Synsbasen bills per call', () => {
  it('are published as changes that cost money, and every other read as a free read', () => {
    for (const entry of synsbasenToolCatalog) {
      if (BILLED.includes(entry.name)) {
        expect(entry.riskLevel, entry.name).toBe('write');
        expect(entry.change, entry.name).toEqual({ movesMoney: false, costsMoney: true, maxBilledLookupsPerCall: 25 });
        // Still on by default and still read-only towards Synsbasen: they change nothing there.
        expect(entry.enabledByDefault, entry.name).toBe(true);
        expect(findTool(`synsbasen_${entry.name}`)!.annotations.readOnlyHint, entry.name).toBe(true);
      } else if (entry.name === 'watch_vehicle' || entry.name === 'unwatch_vehicle') {
        expect(entry.change).toEqual({ movesMoney: false, costsMoney: false });
      } else {
        expect(entry.riskLevel, entry.name).toBe('read');
        expect(entry.change, entry.name).toBeUndefined();
      }
    }
    expect(MAX_BILLED_LOOKUPS_PER_CALL).toBe(25);
  });

  it('run without write access and carry the number of billed lookups in every audit record', async () => {
    const records: Array<Record<string, unknown>> = [];
    const { gw, fetchImpl } = hosted(
      { [`GET ${BASE}/vehicles/dmr_data`]: { body: { data: { insurance_company: 'Forsikring A/S' } } } },
      record => {
        records.push(record);
      },
    );
    const result = await gw.callTool('get_vehicle_dmr_data', { vehicleId: 1001 });
    expect(result.isError).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(records.map(record => [record.action, (record.target as Record<string, unknown>).billedLookups])).toEqual([
      ['start', 1],
      ['finish', 1],
    ]);
  });

  it('do not run when the start record cannot be written, while a free read still does', async () => {
    const { gw, fetchImpl } = hosted(
      {
        [`GET ${BASE}/vehicles/dmr_data`]: { body: { data: {} } },
        [`GET ${BASE}/test_centers/12`]: { body: { data: { id: 12 } } },
      },
      () => {
        throw new Error('sink down');
      },
    );
    const billed = await gw.callTool('get_vehicle_dmr_data', { vehicleId: 1001 });
    expect(billed.isError).toBe(true);
    expect(texts(billed).join(' ')).toContain('was not run');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect((await gw.callTool('get_test_center', { testCenterId: '12' })).isError).toBeUndefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('refuse a call that would make more billed lookups than the cap, before anything is sent', async () => {
    const records: Array<Record<string, unknown>> = [];
    const fetchImpl = stubFetch({ [`GET ${BASE}/vehicles/dmr_data`]: { body: { data: {} } } });
    const client = makeClient(fetchImpl) as unknown as RedactingClient;
    const dmr = SYNSBASEN_TOOLS.find(tool => tool.name === 'synsbasen_get_vehicle_dmr_data')!;
    // A tool that looks up several vehicles in one call, as a later batch tool would.
    const batch = (count: number) => ({ ...dmr, billedLookups: () => count });
    const run = (count: number) =>
      runInCallScope({ policy: { enableWrites: false, disabledTools: new Set<string>(), audit: record => void records.push(record) } }, () =>
        executeTool(batch(count), client, { vehicleId: 1001 }),
      );

    await expect(run(MAX_BILLED_LOOKUPS_PER_CALL + 1)).rejects.toThrow('at most 25 per call');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ action: 'policy_denied', target: { vehicleId: 1001, billedLookups: 26 } });

    await expect(run(MAX_BILLED_LOOKUPS_PER_CALL)).resolves.toBeDefined();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(records.slice(1).map(record => (record.target as Record<string, unknown>).billedLookups)).toEqual([25, 25]);
  });
});

/** Liens as the Personal Property Register publishes them, with made-up people and companies. */
const liens = {
  data: {
    tinglysning_data: {
      service_available: true,
      liabilities: [
        {
          date: '2024-03-01',
          creditors: [
            { type: 'Company', name: 'Eksempel Finans A/S', cvr: '12345678' },
            { type: 'Person', name: 'Jens Testesen', birth_date: '1970-01-02' },
          ],
          debtors: [{ type: 'Person', name: 'Mette Prøvesen', birth_date: '1985-05-06' }, { name: 'Ukendt Form' }],
          floating_charges: [{ amount: 1000, currency: 'DKK', priority: 1, owners: [{ type: 'Company', name: 'Lån ApS', cvr: '87654321' }] }],
          amount: 150000,
          currency: 'DKK',
        },
      ],
      notices: [{ date: '2024-04-01', type: 'Udlæg', creditors: [], debtors: [{ type: 'Person', name: 'Jens Testesen', birth_date: '1970-01-02' }] }],
    },
  },
};
const PERSON_TEXTS = ['Jens Testesen', 'Mette Prøvesen', 'Ukendt Form', '1970-01-02', '1985-05-06', 'birth_date'];
const WITHHELD = { type: 'Person', personDataWithheld: true };

describe('private persons in liens', () => {
  it('are left out of get_vehicle_liens, companies kept', async () => {
    const { gw } = hosted({ [`GET ${BASE}/vehicles/tinglysning_data`]: { body: liens } });
    const result = await gw.callTool('get_vehicle_liens', { vin: 'YV1ABCDE123456789' });
    expect(result.isError).toBeUndefined();
    const data = (result.structuredContent as unknown as typeof liens).data.tinglysning_data;
    const liability = data.liabilities[0]!;
    expect(liability.creditors).toEqual([{ type: 'Company', name: 'Eksempel Finans A/S', cvr: '12345678' }, WITHHELD]);
    expect(liability.debtors).toEqual([WITHHELD, WITHHELD]);
    expect(liability.floating_charges[0]!.owners).toEqual([{ type: 'Company', name: 'Lån ApS', cvr: '87654321' }]);
    expect(liability.amount).toBe(150000);
    expect(data.notices[0]!.debtors).toEqual([WITHHELD]);
    const text = JSON.stringify(result);
    for (const personal of PERSON_TEXTS) expect(text).not.toContain(personal);
  });

  it('are left out over MCP as well', async () => {
    const { mcpClient } = await connect({ [`GET ${BASE}/vehicles/tinglysning_data`]: { body: liens } });
    const result = await mcpClient.callTool({ name: 'synsbasen_get_vehicle_liens', arguments: { vin: 'YV1ABCDE123456789' } });
    const text = texts(result).join(' ');
    expect(text).toContain('Eksempel Finans A/S');
    for (const personal of PERSON_TEXTS) expect(text).not.toContain(personal);
  });

  it('are passed on as published only by get_vehicle_liens_with_persons', async () => {
    const { gw, fetchImpl } = hosted({ [`GET ${BASE}/vehicles/tinglysning_data`]: { body: liens } });
    const result = await gw.callTool('get_vehicle_liens_with_persons', { vin: 'yv1abcde123456789' });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toEqual(liens);
    expect(new URL(String(fetchImpl.mock.calls[0]?.[0])).search).toBe('?vin=YV1ABCDE123456789');
    const only = SYNSBASEN_TOOLS.filter(tool => tool.includesPersonData === true).map(tool => tool.name);
    expect(only).toEqual(['synsbasen_get_vehicle_liens_with_persons']);
  });

  it('are left out of every other tool too', async () => {
    const vehicleWithPerson = {
      data: { id: 1001, brand: 'Volvo', tinglysning_data: liens.data.tinglysning_data, holder: { type: 'person', name: 'Jens Testesen' } },
    };
    const { gw } = hosted({ [`GET ${BASE}/vehicles/1001`]: { body: vehicleWithPerson } });
    const result = await gw.callTool('get_vehicle', { vehicleId: 1001 });
    const data = (result.structuredContent as { data: Record<string, unknown> }).data;
    expect(data.brand).toBe('Volvo');
    expect(data.holder).toEqual({ type: 'person', personDataWithheld: true });
    const text = JSON.stringify(result);
    for (const personal of PERSON_TEXTS) expect(text).not.toContain(personal);
  });

  it('keeps a `__proto__` field a plain field', () => {
    const value = JSON.parse('{"__proto__":{"type":"Person","name":"Jens Testesen"},"a":1}') as unknown;
    const out = withoutPersonData(value) as Record<string, unknown>;
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(JSON.stringify(out)).not.toContain('Jens');
  });
});

describe('image addresses', () => {
  it('are passed on only when https on synsbasen.dk or a subdomain of it', () => {
    for (const allowed of ['https://synsbasen.dk/a.jpg', 'https://images.synsbasen.dk/cars/a.jpg', 'https://CDN.Synsbasen.dk/a.png?x=1']) {
      expect(isSynsbasenImageUrl(allowed), allowed).toBe(true);
    }
    for (const refused of [
      'https://images.vendor.test/a.jpg',
      'http://synsbasen.dk/a.jpg',
      'http://images.synsbasen.dk/a.jpg',
      'https://synsbasen.dk.evil.example/a.jpg',
      'https://evilsynsbasen.dk/a.jpg',
      'https://synsbasen.dk@evil.example/a.jpg',
      'https://user:pw@synsbasen.dk/a.jpg',
      'https://synsbasen.dk:8443/a.jpg',
      'https://synsbasen.dk./a.jpg',
      'javascript:alert(1)//synsbasen.dk',
      'data:image/png;base64,AAAA',
      '/relative/synsbasen.dk.jpg',
      42,
      { href: 'https://synsbasen.dk/a.jpg' },
    ]) {
      expect(isSynsbasenImageUrl(refused), String(refused)).toBe(false);
    }
  });

  it('drop a foreign, http or look-alike image address from a result, at any depth', () => {
    const out = withSafeImageUrls({
      image_url: 'https://synsbasen.dk.evil.example/a.jpg',
      vehicle: { imageUrl: 'https://images.synsbasen.dk/a.jpg', brand: 'Volvo' },
      list: [{ image_url: 'http://synsbasen.dk/a.jpg', id: 1 }, { image_url: 'https://synsbasen.dk/b.jpg', id: 2 }],
      empty: { image_url: null },
    });
    expect(out).toEqual({
      vehicle: { imageUrl: 'https://images.synsbasen.dk/a.jpg', brand: 'Volvo' },
      list: [{ id: 1 }, { image_url: 'https://synsbasen.dk/b.jpg', id: 2 }],
      empty: { image_url: null },
    });
  });

  it('are filtered in tool results', async () => {
    const answer = {
      data: { id: 1001, registration: 'AB12345', image_url: 'https://images.vendor.test/a.jpg', photo: { imageUrl: 'https://img.synsbasen.dk/1001.jpg' } },
    };
    const { gw } = hosted({ [`POST ${BASE}/vehicles/by_image`]: { body: answer } });
    const result = await gw.callTool('identify_vehicle_from_image', { imageUrl: 'https://images.vendor.test/a.jpg' });
    expect(result.structuredContent).toEqual({
      data: { id: 1001, registration: 'AB12345', photo: { imageUrl: 'https://img.synsbasen.dk/1001.jpg' } },
    });
    expect(texts(result).join(' ')).not.toContain('images.vendor.test');
  });
});
