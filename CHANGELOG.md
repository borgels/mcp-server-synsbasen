# Changelog

## Unreleased

- The package is not on npm: README and server.json no longer offer `npx`; install from the tarball on the GitHub
  release. `release.yml` attaches the tarball to a release for the tag and skips npm and the MCP Registry until the
  repository variable `NPM_PUBLISH` is `true`.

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
