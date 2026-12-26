/** The questions in the partner form. Change an option here and it changes in the form, the WhatsApp message and the dashboard. */
export const offers = ['Sell eBooks / Digital Products', 'Sell Pre-recorded Music Courses', 'Offer Live Music Classes', 'Offer One-on-One Music Lessons', 'Offer Group Music Classes', 'Become a Music Instructor', 'Sell Musical Instruments / Music Accessories', 'Other']
export const instruments = ['Flute', 'Guitar', 'Piano / Keyboard', 'Tabla', 'Sitar', 'Violin', 'Harmonium', 'Drums', 'Vocals / Singing', 'Other']
export const experience = ['Beginner – Less than 1 year', '1–3 years', '3–5 years', '5–10 years', 'More than 10 years', 'Professional / Performing Artist', 'Music Teacher / Instructor']
export const partnerStatuses = ['New', 'Contacted', 'In Discussion', 'Approved', 'Rejected']

/** Country and calling code. The names come from the browser. */
const codes = 'IN91 AF93 AL355 DZ213 AD376 AO244 AG1268 AR54 AM374 AU61 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 BZ501 BJ229 BT975 BO591 BA387 BW267 BR55 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CR506 CI225 HR385 CU53 CY357 CZ420 DK45 DJ253 DM1767 DO1809 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FJ679 FI358 FR33 GA241 GM220 GE995 DE49 GH233 GR30 GD1473 GT502 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 ID62 IR98 IQ964 IE353 IL972 IT39 JM1876 JP81 JO962 KZ7 KE254 KI686 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MR222 MU230 MX52 FM691 MD373 MC377 MN976 ME382 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NZ64 NI505 NE227 NG234 KP850 MK389 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1787 QA974 RE262 RO40 RU7 RW250 KN1869 LC1758 VC1784 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TO676 TT1868 TN216 TR90 TM993 TV688 UG256 UA380 AE971 GB44 US1 UY598 UZ998 VU678 VE58 VN84 YE967 ZM260 ZW263'
let list
export function countries() {
  if (list) return list
  let names
  try { names = new Intl.DisplayNames(['en'], { type: 'region' }) } catch { /* an old browser shows the short code */ }
  const all = codes.split(' ').map((c) => ({ id: c.slice(0, 2), code: c.slice(2), name: names?.of(c.slice(0, 2)) || c.slice(0, 2) }))
  return (list = [all[0], ...all.slice(1).sort((a, b) => a.name.localeCompare(b.name))])
}
