# mcp-server-synsbasen

A [Model Context Protocol](https://modelcontextprotocol.io) server for the [Synsbasen API](https://api.synsbasen.dk/v1/docs): Danish vehicle data from the Motor Register (DMR), periodic inspections, insurance, leasing, valuations, liens from the Personal Property Register and the model catalogue. It lets Claude, or any other MCP-capable assistant, look a vehicle up by registration number, VIN or photo, for example when a car dealer takes a car in trade or a workshop books an inspection.

> This is an independent, unofficial project. It is not developed, endorsed or supported by Synsbasen.

- **Reads only**, apart from the account's watch list, which is opt-in.
- **The cost is visible.** Lookups that use a token at Synsbasen have their own tools, so the assistant can see the cost before it calls.
- **Private persons withheld.** Only one tool passes on the private persons named in liens; every other tool replaces them.
- **Built to be run for others.** The API key is kept out of errors, logs and results, and a host can embed the tools.

## What you can ask

The answers below are shortened. The vehicles and numbers are made up.

**"What do we know about AB12345?"**
> A 2019 Volkswagen Golf 1.5 TSI, petrol, 84,000 km at the last inspection. Approved at the periodic inspection on 14 March, next one due in 2027.

Uses `synsbasen_get_vehicle` with inspections.

**"Is the car insured, and is it on a leasing contract?"**
> Insured with a Danish insurer since 2021. No active leasing.

Uses `synsbasen_get_vehicle_dmr_data` (1 token).

**"Are there any liens on VIN WVWZZZAUZKW123456?"**
> One lien, registered by a finance company in 2022. No other notices.

Uses `synsbasen_get_vehicle_liens` (1 token).

**"What is this car in the photo worth?"**
> The plate reads CD67890: a 2020 Toyota Corolla hybrid. The current valuation is 168,000 DKK.

Uses `synsbasen_identify_vehicle_from_image` and `synsbasen_get_vehicle_valuation`.

**"How many tokens do we have left this month?"**
> 342 tokens left this period.

Uses `synsbasen_get_token_balance`.

## What it covers

| Area | What the assistant can do |
|---|---|
| Vehicles | Look up by registration number, VIN, id or photo; search and count by attributes |
| Live data | Insurance, next inspection, leasing, valuations and liens, one token each |
| Inspections and test centres | Inspections with faults found; active and inactive test centres |
| Model catalogue | Brands, models, variants, versions and body types |
| Watch list | Read; watch or unwatch a vehicle (opt-in) |

Every tool, with its cost at Synsbasen, is in [docs/tools.md](docs/tools.md).

## Quick start

Requires Node.js 22 or later and an API key for the Synsbasen API. Create an account at [api.synsbasen.dk](https://api.synsbasen.dk) (30 days free on the Advanced plan, no card) and copy the key from the dashboard. The package is not on npm; install it from the tarball attached to a [GitHub release](https://github.com/borgels/mcp-server-synsbasen/releases) (replace `0.1.0` with the version you want):

```bash
npm install -g https://github.com/borgels/mcp-server-synsbasen/releases/download/v0.1.0/mcp-server-synsbasen-0.1.0.tgz
```

This puts the `mcp-server-synsbasen` command (the stdio server) on your PATH. Or build from source:

```bash
git clone https://github.com/borgels/mcp-server-synsbasen.git
cd mcp-server-synsbasen
npm ci
npm run build
# the stdio server is then: node dist/transports/stdio.js
```

Claude Code:

```bash
claude mcp add synsbasen \
  --env SYNSBASEN_API_KEY=<key> \
  -- mcp-server-synsbasen
```

Claude Desktop (`claude_desktop_config.json`), or any client that launches stdio servers:

```json
{
  "mcpServers": {
    "synsbasen": {
      "command": "mcp-server-synsbasen",
      "env": {
        "SYNSBASEN_API_KEY": "<key>"
      }
    }
  }
}
```

From a source checkout, use `"command": "node"` with `"args": ["/path/to/mcp-server-synsbasen/dist/transports/stdio.js"]` instead.

Add `SYNSBASEN_ENABLE_WRITES=true` to allow the watch list changes. All settings and the Docker image are in [docs/configuration.md](docs/configuration.md).

## Security in short

- Every caller acts with the rights of the configured API key. Put per-user access control in a gateway in front of the server, or embed the tools and decide per call.
- The API key is sent only to Synsbasen and redacted from errors, logs, the audit log and every result.
- The server keeps nothing. Its audit log hashes registration numbers and VINs.
- A registration number or VIN can point to a person, and liens name private persons; that reaches the language model your client uses only through the one tool made for it.

The security model and threat model are in [docs/security.md](docs/security.md). Report vulnerabilities as described in [SECURITY.md](SECURITY.md).

## Documentation

- [docs/tools.md](docs/tools.md): every tool, billed lookups, personal data and image addresses.
- [docs/configuration.md](docs/configuration.md): all settings, Docker and HTTP.
- [docs/security.md](docs/security.md): security model and threat model.
- [docs/embedding.md](docs/embedding.md): running the tools inside your own application (`./gateway`).
- [docs/development.md](docs/development.md): development, project layout and releasing.
- [CHANGELOG.md](CHANGELOG.md) and [CONTRIBUTING.md](CONTRIBUTING.md).

## License

The code is source-available under the [Functional Source License, Version 1.1, ALv2 Future License](LICENSE) (FSL-1.1-ALv2).

In plain words:

- **Allowed:** reading the code, running it, changing it, using it inside your own organisation (also commercially), using it for non-commercial education and research, and contributing changes back.
- **Not allowed:** making it, or something built from it, available to others as a commercial product or service that competes with it, for example a hosted service with the same functionality.
- **Becomes Apache-2.0:** each version is also licensed under the Apache License 2.0 from two years after it is released.

The terms in [LICENSE](LICENSE) are what apply; this summary does not replace them.
