# Tools

Every tool, what it costs at Synsbasen, and how personal data and image addresses are handled.

## All tools

| Tool | Purpose | Cost at Synsbasen |
|---|---|---|
| `synsbasen_search_capabilities` | Find the tools that fit a question. | None (no request) |
| `synsbasen_check_connection` | Check that the API key works. | 1 request |
| `synsbasen_get_token_balance` | Tokens left this period. | 1 request |
| `synsbasen_get_vehicle` | One vehicle by registration number, VIN or id, with optional free expansions (inspections, equipment, emission, engine, weight, body, periodic taxes, permits, leasing periods, stored valuations, ...). | 1 request |
| `synsbasen_search_vehicles` | Search or count vehicles by their attributes. | 1 request |
| `synsbasen_get_vehicle_dmr_data` | Live Motor Register data: insurance with history, next inspection, inspection notices, leasing, Euro norm, battery. | 1 token |
| `synsbasen_get_vehicle_liens` | Live liens and notices from the Personal Property Register, by VIN. Private persons among creditors, debtors and owners are shown only as `{ "type": "Person", "personDataWithheld": true }`; companies keep name and company number. | 1 token (none with an own certificate) |
| `synsbasen_get_vehicle_liens_with_persons` | The same liens and notices with private persons as published (name, birth date). **Personal data**; the only tool that passes it on, so a host can grant it on its own. | 1 token (none with an own certificate) |
| `synsbasen_get_vehicle_valuation` | The vehicle with live valuations. | 1 token when live, else none |
| `synsbasen_identify_vehicle_from_image` | Read the number plate in a photo and look the vehicle up. | 1 token |
| `synsbasen_search_leasing_periods` | Search leasing periods. | 1 request |
| `synsbasen_search_appraisals` | Search stored valuations. | 1 request |
| `synsbasen_get_inspection` | One inspection with faults found and the report link. | 1 request |
| `synsbasen_search_inspections` | Search inspections. | 1 request |
| `synsbasen_list_test_centers` | Active test centres. | 1 request |
| `synsbasen_get_test_center` | One test centre. | 1 request |
| `synsbasen_search_test_centers` | Search test centres, inactive ones included. | 1 request |
| `synsbasen_list_brands` | All brands. | 1 request |
| `synsbasen_get_catalog_entry` | One brand, model, variant or version, or the entries below it. | 1 request |
| `synsbasen_search_catalog` | Search one level of the model catalogue. | 1 request |
| `synsbasen_get_body_types` | Body types. | 1 request |
| `synsbasen_get_dealer_plate` | Insurance of a dealer plate, looked up live. | 1 token |
| `synsbasen_list_watched_vehicles` | The account's watch list. | Free |
| `synsbasen_get_watched_vehicle` | Whether one vehicle is watched. | Free |
| `synsbasen_watch_vehicle` *(write)* | Put a vehicle on the watch list (its changes go to the account's own webhooks). | Free |
| `synsbasen_unwatch_vehicle` *(write, destructive)* | Take a vehicle off the watch list. | Free |

Synsbasen counts every successful request against the subscription's monthly request quota, and the live lookups also use tokens from a monthly allowance that does not roll over (see the API documentation, "Usage Quota"). Only `200 OK` answers count. Expansions that cost tokens (`dmr_data`, `tinglysning_data`, live `appraisals`) are not offered on `get_vehicle`; each has its own tool, so a client can see the cost before it calls.

**Billed lookups.** The tools that cost a token per call (`get_vehicle_dmr_data`, `get_vehicle_liens`, `get_vehicle_liens_with_persons`, `get_vehicle_valuation`, `identify_vehicle_from_image`, `get_dealer_plate`) change nothing at Synsbasen and keep their read-only annotations, but the gateway publishes them as changes that cost money (see [embedding.md](embedding.md)). Each looks up one vehicle, plate or image per call; a call that would make more than 25 billed lookups (`MAX_BILLED_LOOKUPS_PER_CALL`) is refused before anything is sent. Like a write, a billed lookup does not run unless its audit start record is written, and every audit record of the call carries `target.billedLookups`, the number of billed lookups.

**Personal data.** The vehicle data is about vehicles, not owners: the API returns no owner, user, address or personal number. Two things can still be personal data: a registration number or VIN can point to a person through the owner, and the liens name private creditors and debtors with their birth dates, as the Personal Property Register publishes them. Only `get_vehicle_liens_with_persons` passes those persons on; every other tool, `get_vehicle_liens` included, replaces a private person anywhere in its answer by `{ "type": "Person", "personDataWithheld": true }` and drops any `birth_date`. The server passes on what Synsbasen returns for the account's key, apart from that, and keeps nothing; its audit log hashes registration numbers and VINs and keeps only the attribute names of a search.

**Image addresses.** An `image_url` or `imageUrl` in an answer is passed on only when it is an `https` address on `synsbasen.dk` or a subdomain of it, without a user name, password or port of its own; any other value (another host, `http`, a look-alike such as `synsbasen.dk.evil.example`) is dropped with its field.

Webhooks are configured in Synsbasen's dashboard and delivered to the account's own address; this server does not receive them.
