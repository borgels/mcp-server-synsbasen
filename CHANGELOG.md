# Changelog

## Unreleased

- The package is not on npm: README and server.json no longer offer `npx`; install from the tarball on the GitHub
  release. `release.yml` attaches the tarball to a release for the tag and skips npm and the MCP Registry until the
  repository variable `NPM_PUBLISH` is `true`.
- Lookups Synsbasen bills per call (live Motor Register data, liens, live valuations, image recognition, dealer
  plates) are published in the gateway catalog as changes that cost money (`riskLevel: 'write'`,
  `change.costsMoney: true`), so a host counts them in its brake. They fail closed when the audit start record
  cannot be written, carry `target.billedLookups` in their audit records, and a call is refused above 25 billed
  lookups (`MAX_BILLED_LOOKUPS_PER_CALL`).
- Private persons in liens (name, birth date) are passed on only by the new `synsbasen_get_vehicle_liens_with_persons`;
  every other tool, `synsbasen_get_vehicle_liens` included, shows them as `{ type, personDataWithheld: true }`.
- An `image_url` or `imageUrl` in an answer is passed on only when it is https on synsbasen.dk or a subdomain of it.

## 0.1.0

- First version, from the MCP server template. Every lookup the Synsbasen API
  (version 1) offers: vehicles by registration number, VIN, id or image, vehicle
  search, live Motor Register data, liens and notices from the Personal
  Property Register, valuations, leasing periods, inspections, test centres,
  the model catalogue, body types, dealer plates and the token balance; and
  the watch list (list, check, watch, unwatch; the last two are writes).
- Audit: registration numbers and VINs are hashed, also when given in an id
  field; search filters are logged by attribute name only.
- Gateway (`./gateway`): `apiKey` is required, `baseUrl` defaults to
  `https://api.synsbasen.dk/v1`, and the key is sent only to `api.synsbasen.dk`
  as `Authorization: Bearer <key>`; a gateway refuses any other address. Errors carry only the HTTP status and the
  vendor's request id.
