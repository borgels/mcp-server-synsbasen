/**
 * What a tool result may pass on, applied to every result after the API answered:
 *
 * - Private persons in liens (`withoutPersonData`): the Personal Property Register names private creditors, debtors
 *   and owners with their name and birth date. Only `synsbasen_get_vehicle_liens_with_persons` passes them on, so a
 *   host can give that one tool to a role of its own; every other tool replaces each person by `{ type,
 *   personDataWithheld: true }`. Companies (name and company number) are kept.
 * - Image addresses (`withSafeImageUrls`): an `image_url` or `imageUrl` is passed on only when it is an https address
 *   on Synsbasen's own domain (synsbasen.dk or a subdomain of it); any other value is dropped with its field.
 */

/** Deeper than this a value is replaced, never passed on (as in nestedFailuresAsStatus). */
const MAX_DEPTH = 64;
const TOO_DEEP = '[nested too deep]';

/** Lists of parties in liens and notices: every entry that is not a company is treated as a private person. */
const PARTY_LISTS = new Set(['creditors', 'debtors', 'owners']);
/** Fields that only a person has: dropped wherever they appear. */
const PERSON_FIELDS = new Set(['birth_date', 'birthDate', 'cpr']);

function typeOf(value: Record<string, unknown>): string | undefined {
  return typeof value.type === 'string' ? value.type : undefined;
}

function isCompany(value: unknown): boolean {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && typeOf(value as Record<string, unknown>)?.toLowerCase() === 'company';
}

function isPerson(value: Record<string, unknown>): boolean {
  return typeOf(value)?.toLowerCase() === 'person';
}

/** A private person, as every tool but the one with persons shows it: the kind of party, nothing that names them. */
function withheldPerson(value: unknown): { type: string; personDataWithheld: true } {
  const type = typeof value === 'object' && value !== null && !Array.isArray(value) ? typeOf(value as Record<string, unknown>) : undefined;
  return { type: type !== undefined && type.toLowerCase() !== 'company' && type.length <= 20 ? type : 'Person', personDataWithheld: true };
}

/**
 * Copy of a result with every private person in a list of parties (`creditors`, `debtors`, `owners`) and every
 * object of type `Person` reduced to `{ type, personDataWithheld: true }`, and every `birth_date`, `birthDate` or
 * `cpr` field dropped wherever it appears. An entry of a party list that is not plainly a company counts as a
 * person, so an unknown shape is withheld rather than passed on.
 */
export function withoutPersonData(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return TOO_DEEP;
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.map(entry => withoutPersonData(entry, depth + 1));
  const record = value as Record<string, unknown>;
  if (isPerson(record)) return withheldPerson(record);
  // Object.fromEntries defines own fields, so a `__proto__` key from the API stays a plain field.
  return Object.fromEntries(
    Object.entries(record)
      .filter(([key]) => !PERSON_FIELDS.has(key))
      .map(([key, entry]) => [
        key,
        PARTY_LISTS.has(key) && Array.isArray(entry)
          ? entry.map(party => (isCompany(party) ? withoutPersonData(party, depth + 2) : withheldPerson(party)))
          : withoutPersonData(entry, depth + 1),
      ]),
  );
}

/** The fields that carry an image address in an answer. */
const IMAGE_URL_FIELDS = new Set(['image_url', 'imageUrl']);

/** Synsbasen's own domain: an image address is passed on only on it or a subdomain of it. */
export const SYNSBASEN_IMAGE_DOMAIN = 'synsbasen.dk';

/**
 * Whether an image address may be passed on: https, no user name or password, no port of its own, and the host is
 * synsbasen.dk or ends in `.synsbasen.dk` (so `synsbasen.dk.evil.example` and `evilsynsbasen.dk` are not).
 */
export function isSynsbasenImageUrl(value: unknown): boolean {
  if (typeof value !== 'string' || value.length > 2000) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || url.port !== '') return false;
  const host = url.hostname;
  return host === SYNSBASEN_IMAGE_DOMAIN || host.endsWith(`.${SYNSBASEN_IMAGE_DOMAIN}`);
}

/** Copy of a result in which every `image_url` or `imageUrl` that is not an address on Synsbasen's domain is dropped. */
export function withSafeImageUrls(value: unknown, depth = 0): unknown {
  if (depth > MAX_DEPTH) return TOO_DEEP;
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) return value.map(entry => withSafeImageUrls(entry, depth + 1));
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([key, entry]) => !IMAGE_URL_FIELDS.has(key) || entry === null || entry === undefined || isSynsbasenImageUrl(entry))
      .map(([key, entry]) => [key, withSafeImageUrls(entry, depth + 1)]),
  );
}
