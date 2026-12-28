// A schema.org node, written into the page as JSON-LD for search engines.
export type JsonLd = { [key: string]: JsonLdValue };
type JsonLdValue = string | number | boolean | undefined | JsonLd | readonly JsonLdValue[];
