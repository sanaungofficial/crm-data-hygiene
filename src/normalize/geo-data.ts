import { lettersOnly } from "../text.js";

export type GeoName = {
  code: string;
  name: string;
};

const COUNTRY_LINES = `
US United States
GB United Kingdom
CA Canada
AU Australia
NZ New Zealand
IE Ireland
DE Germany
FR France
ES Spain
IT Italy
NL Netherlands
BE Belgium
SE Sweden
NO Norway
DK Denmark
FI Finland
CH Switzerland
AT Austria
PT Portugal
PL Poland
CZ Czechia
GR Greece
HU Hungary
RO Romania
BG Bulgaria
HR Croatia
SK Slovakia
SI Slovenia
LT Lithuania
LV Latvia
EE Estonia
IS Iceland
LU Luxembourg
MT Malta
CY Cyprus
IN India
PK Pakistan
BD Bangladesh
LK Sri Lanka
NP Nepal
CN China
JP Japan
KR South Korea
KP North Korea
TW Taiwan
HK Hong Kong
MO Macao
SG Singapore
MY Malaysia
TH Thailand
VN Vietnam
PH Philippines
ID Indonesia
AE United Arab Emirates
SA Saudi Arabia
IL Israel
TR Turkey
QA Qatar
KW Kuwait
EG Egypt
ZA South Africa
NG Nigeria
KE Kenya
GH Ghana
MA Morocco
BR Brazil
MX Mexico
AR Argentina
CL Chile
CO Colombia
PE Peru
UY Uruguay
CR Costa Rica
PA Panama
JM Jamaica
TT Trinidad and Tobago
PR Puerto Rico
UA Ukraine
RU Russia
GE Georgia
AM Armenia
KZ Kazakhstan
AF Afghanistan
AL Albania
DZ Algeria
AD Andorra
AO Angola
AG Antigua and Barbuda
AZ Azerbaijan
BH Bahrain
BY Belarus
BZ Belize
BJ Benin
BT Bhutan
BO Bolivia
BA Bosnia and Herzegovina
BW Botswana
BN Brunei
BF Burkina Faso
BI Burundi
KH Cambodia
CM Cameroon
CV Cabo Verde
CF Central African Republic
TD Chad
KM Comoros
CG Congo
CD Democratic Republic of the Congo
DJ Djibouti
DM Dominica
DO Dominican Republic
EC Ecuador
SV El Salvador
GQ Equatorial Guinea
ER Eritrea
SZ Eswatini
ET Ethiopia
FJ Fiji
GA Gabon
GM Gambia
GT Guatemala
GN Guinea
GW Guinea-Bissau
GY Guyana
HT Haiti
HN Honduras
IR Iran
IQ Iraq
CI Cote d'Ivoire
JO Jordan
KI Kiribati
XK Kosovo
KG Kyrgyzstan
LA Laos
LB Lebanon
LS Lesotho
LR Liberia
LY Libya
LI Liechtenstein
MG Madagascar
MW Malawi
MV Maldives
ML Mali
MH Marshall Islands
MR Mauritania
MU Mauritius
FM Micronesia
MD Moldova
MC Monaco
MN Mongolia
ME Montenegro
MZ Mozambique
MM Myanmar
NA Namibia
NR Nauru
NI Nicaragua
NE Niger
MK North Macedonia
OM Oman
PW Palau
PG Papua New Guinea
PY Paraguay
RW Rwanda
KN Saint Kitts and Nevis
LC Saint Lucia
VC Saint Vincent and the Grenadines
WS Samoa
SM San Marino
ST Sao Tome and Principe
SN Senegal
RS Serbia
SC Seychelles
SL Sierra Leone
SB Solomon Islands
SO Somalia
SS South Sudan
SD Sudan
SR Suriname
SY Syria
TJ Tajikistan
TZ Tanzania
TL Timor-Leste
TG Togo
TO Tonga
TN Tunisia
TM Turkmenistan
TV Tuvalu
UG Uganda
UZ Uzbekistan
VU Vanuatu
VA Vatican City
VE Venezuela
YE Yemen
ZM Zambia
ZW Zimbabwe
`;

const COUNTRY_ALIASES: Array<[string, string]> = [
  ["usa", "US"],
  ["us", "US"],
  ["united states of america", "US"],
  ["uk", "GB"],
  ["u.k.", "GB"],
  ["great britain", "GB"],
  ["britain", "GB"],
  ["uae", "AE"],
  ["czech republic", "CZ"],
  ["holland", "NL"],
  ["the netherlands", "NL"],
  ["south korea", "KR"],
  ["republic of korea", "KR"],
  ["korea, republic of", "KR"],
  ["north korea", "KP"],
  ["russia", "RU"],
  ["russian federation", "RU"],
  ["vietnam", "VN"],
  ["viet nam", "VN"],
  ["ivory coast", "CI"],
  ["cote d ivoire", "CI"],
  ["burma", "MM"],
  ["taiwan", "TW"],
  ["republic of china", "TW"],
  ["hong kong sar", "HK"],
  ["macao", "MO"],
  ["prc", "CN"],
  ["people's republic of china", "CN"],
  ["trinidad", "TT"],
];

function buildCountryMap(): Map<string, GeoName> {
  const byCode = new Map<string, GeoName>();
  const byKey = new Map<string, GeoName>();
  for (const line of COUNTRY_LINES.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const space = trimmed.indexOf(" ");
    if (space <= 0) continue;
    const code = trimmed.slice(0, space);
    const name = trimmed.slice(space + 1);
    const entry = { code, name };
    byCode.set(code, entry);
    byKey.set(lettersOnly(code), entry);
    byKey.set(lettersOnly(name), entry);
  }
  for (const [alias, code] of COUNTRY_ALIASES) {
    const entry = byCode.get(code);
    if (!entry) {
      throw new Error(`Unknown country alias target: ${code}`);
    }
    byKey.set(lettersOnly(alias), entry);
  }
  return byKey;
}

const US_STATE_LINES = `
AL Alabama
AK Alaska
AZ Arizona
AR Arkansas
CA California
CO Colorado
CT Connecticut
DE Delaware
FL Florida
GA Georgia
HI Hawaii
ID Idaho
IL Illinois
IN Indiana
IA Iowa
KS Kansas
KY Kentucky
LA Louisiana
ME Maine
MD Maryland
MA Massachusetts
MI Michigan
MN Minnesota
MS Mississippi
MO Missouri
MT Montana
NE Nebraska
NV Nevada
NH New Hampshire
NJ New Jersey
NM New Mexico
NY New York
NC North Carolina
ND North Dakota
OH Ohio
OK Oklahoma
OR Oregon
PA Pennsylvania
RI Rhode Island
SC South Carolina
SD South Dakota
TN Tennessee
TX Texas
UT Utah
VT Vermont
VA Virginia
WA Washington
WV West Virginia
WI Wisconsin
WY Wyoming
DC District of Columbia
PR Puerto Rico
`;

const CA_REGION_LINES = `
AB Alberta
BC British Columbia
MB Manitoba
NB New Brunswick
NL Newfoundland and Labrador
NS Nova Scotia
NT Northwest Territories
NU Nunavut
ON Ontario
PE Prince Edward Island
QC Quebec
SK Saskatchewan
YT Yukon
`;

const AU_REGION_LINES = `
NSW New South Wales
VIC Victoria
QLD Queensland
SA South Australia
WA Western Australia
TAS Tasmania
NT Northern Territory
ACT Australian Capital Territory
`;

function buildRegionMap(lines: string, aliases: Array<[string, string]> = []): Map<string, GeoName> {
  const byCode = new Map<string, GeoName>();
  const byKey = new Map<string, GeoName>();
  for (const line of lines.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const space = trimmed.indexOf(" ");
    const code = trimmed.slice(0, space);
    const name = trimmed.slice(space + 1);
    const entry = { code, name };
    byCode.set(code, entry);
    byKey.set(lettersOnly(code), entry);
    byKey.set(lettersOnly(name), entry);
  }
  for (const [alias, code] of aliases) {
    const entry = byCode.get(code);
    if (!entry) throw new Error(`Unknown region alias target: ${code}`);
    byKey.set(lettersOnly(alias), entry);
  }
  return byKey;
}

export const COUNTRIES = buildCountryMap();
export const US_STATES = buildRegionMap(US_STATE_LINES, [
  ["washington dc", "DC"],
  ["washingtondc", "DC"],
  ["d c", "DC"],
  ["district of columbia", "DC"],
]);
export const CA_REGIONS = buildRegionMap(CA_REGION_LINES, [
  ["newfoundland", "NL"],
  ["prince edward island", "PE"],
  ["pei", "PE"],
]);
export const AU_REGIONS = buildRegionMap(AU_REGION_LINES, [["nsw", "NSW"]]);

export function lookupGeo(map: Map<string, GeoName>, value: string | null): GeoName | null {
  if (!value) return null;
  return map.get(lettersOnly(value)) ?? null;
}
