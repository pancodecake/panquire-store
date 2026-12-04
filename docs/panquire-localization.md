# Panquire storefront localization

## Sources of truth

- Theme interface copy lives in `locales/<locale>.json`. English in `en.default.json` is the default. Use Shopify's `t` filter. The `panquire.holiday` and `panquire.shopping` groups contain the new campaign, navigation, cart and purchasing labels.
- Editorial copy, merchant policies, menus, product descriptions and translatable metadata belong to Shopify resources. The homepage buying guide and Holiday Sale story are now editable in their own theme sections and appear in Shopify's translation resources. Keep their section and setting IDs stable so existing translations stay attached.
- Keep model IDs, numeric specifications, prices, currency codes, option identities, and the category/field names used by specification parsers stable. Translate the displayed labels separately. A product specification stored as a pipe-delimited record must retain its machine-readable category and field columns.
- Shopify Markets and Languages own the active market, locale, locale-aware URLs and checkout context. The custom header picker submits Shopify's localization form. A manual choice applies immediately through Shopify, and a country change keeps the active locale when possible. Saved preferences and browser languages (exact locale, then base language) are considered before country recommendations when the new market does not offer the active locale.
- Cart, predictive search, and AJAX updates keep using Shopify-rendered section content and Shopify's localized route variables. The stock counter uses server-rendered message templates and formats quantities using the document language in the browser. Country selection and displayed currency remain separate from the cart currency. The storefront's existing USD conversion and fixed EUR display rules remain in place. The cart displays a localized USD notice when cart currency is USD, including possible bank or card fees.

## Translation checks

Run the theme dictionary check for the languages currently published in Shopify. Add a language code here after Shopify Admin confirms it is published.

```sh
node scripts/check-theme-locales.mjs ar de es fr id it ja ko nl pl pt-BR ro ru sv tr ur vi zh-CN
node --test tests/locale-resolution.test.mjs tests/translation-escaping.test.cjs
shopify theme check
```

The dictionary script reports missing/default keys, literal references, interpolation mismatches, possible English literals and keys without a static reference. String scanning is a starting point. Dynamic keys, prose interpolated from settings, script-generated fields and text embedded in artwork require review. Six old shipping keys use a link placeholder in legacy dictionaries; the cart and purchase panel now use the localized shipping resources. A complete theme check also compares bundled locale files for unpublished languages.

`scripts/audit-localization.mjs` audits merchant-managed resources using a read-only snapshot or scoped Admin credentials. Before writing translations, check the current locale, existing translation and source digest. Add missing translations first and review outdated translations against the current English source. Never copy a translated value by title or word match alone when the meanings, placeholder sets or qualifications differ.

## SEO and release

Use Shopify's localized resource URLs, canonical URL and native SEO output from `content_for_header`. Use the route objects for AJAX endpoints and the `pq-local-path` snippet for bare resource links. Store translated SEO titles and descriptions in the relevant Shopify listing. Check localized Open Graph cards as well as the search title and description. Preserve local URL handles unless a localized-handle change and its redirect behavior have been reviewed. Check canonical, hreflang (including reciprocity), sitemap discovery, and structured data on real market URLs before marking a language complete.

Publish the theme branch through the GitHub connection and verify the live theme in Shopify. Theme code follows the branch. Native translations are Shopify records, so include a translation export when handing the store over or migrating themes.

## Remaining review

1. In Shopify Admin → **Settings → Languages → Export**, export untranslated and outdated content for each published language. In **Apps → Translate & Adapt**, review the live theme's homepage guide, hero, reviews, product features, navigation and remaining section settings. Review all products, pages, articles, collections, menus, and market overrides. Import translated CSV rows or save the translations directly in Translate & Adapt.
2. Review purchase, delivery, warranty, and legal terms with qualified reviewers before publishing changes to those records. Confirm checkout-owned and app-owned text in Shopify Admin separately. The packaged theme locale files cover storefront UI.
3. Review the technical metafields and structured data on T-01, T-02, and T-03. The Admin product translation audit found three products. No T-04 record appeared in that audit.
4. Localize text embedded in graphics through separate market-approved image assets or move it into an editable HTML text layer. Compare desktop and mobile lengths, RTL alignment and actual account/cart/checkout flows on the published market URLs.

## Glossary

| Concept | Preferred English | Context |
| --- | --- | --- |
| Product type, T-01 and T-02 | Electric dirt bike | Off-road motorcycle. Distinct from a pedal-assist e-bike. |
| Product type, T-03 | Mini electric motorcycle | Road-oriented configuration. The product name does not imply road approval. |
| Power | Peak power | Preserve the distinction between peak and continuous ratings. |
| Battery | Removable lithium-ion battery | Preserve V, Ah and kWh and the difference between capacity and nominal energy. |
| Load | Maximum load | Distinct from bike weight and suspension rider-weight range. |
| Range | Stated Eco-mode range | Preserve the operating conditions and any qualification. |
