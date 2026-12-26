/**
 * The home page's satellite map: where things are, and how a place becomes a point on the picture.
 *
 * Positions and road lines: © OpenStreetMap contributors (ODbL), simplified. Kunnathur is not on
 * OpenStreetMap; its position comes from the GPS tags of two photographs and is approximate.
 * Satellite pictures (public/images/map): EOxCloudless 2016, CC BY 4.0, cropped to VIEWS below and
 * brightened. Changing a view means making its picture again.
 */
import { STAY_POINT } from "@/lib/geo";

export type CircuitKey = "nava_tirupati" | "nava_kailayam";
export type LabelSide = "t" | "b" | "l" | "r";
export type LatLng = readonly [lat: number, lng: number];
type Shape = "wide" | "tall";

export interface MapPlace {
  at: LatLng;
  en: string;
  ta: string;
  /** Where the photograph sits, in percent, clear of its neighbours; a line joins it to the real spot. */
  wide: readonly [x: number, y: number, side: LabelSide];
  tall: readonly [x: number, y: number, side: LabelSide];
  /** The drive from the stay, as an encoded polyline. */
  road: string;
}

/** The stay, beside the Thirukolur temple. */
export const STAY_AT: LatLng = [STAY_POINT.lat, STAY_POINT.lng];

/** Centre, width in degrees of longitude, and drawing size of each picture. */
const VIEWS: Record<CircuitKey, Record<Shape, { lat: number; lng: number; span: number }>> = {
  nava_tirupati: { wide: { lng: 77.95, lat: 8.6175, span: 0.13 }, tall: { lng: 77.95, lat: 8.612, span: 0.122 } },
  nava_kailayam: { wide: { lng: 77.73, lat: 8.65, span: 0.8 }, tall: { lng: 77.73, lat: 8.66, span: 0.8 } },
};
export const SIZE: Record<Shape, { w: number; h: number }> = { wide: { w: 1200, h: 600 }, tall: { w: 400, h: 500 } };

const PICTURE: Record<CircuitKey, string> = { nava_tirupati: "tirupati", nava_kailayam: "kailayam" };
export const picture = (key: CircuitKey, shape: Shape) => `/images/map/${PICTURE[key]}-${shape}.webp`;

const rad = Math.PI / 180;
const north = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * rad) / 2)) / rad;
const n = (v: number) => Math.round(v * 10) / 10;

/** A place on the picture, in its drawing units (Web Mercator, as the satellite picture is). */
export function project(key: CircuitKey, shape: Shape, [lat, lng]: LatLng): { x: number; y: number } {
  const v = VIEWS[key][shape];
  const { w, h } = SIZE[shape];
  const scale = w / v.span;
  return { x: n(w / 2 + (lng - v.lng) * scale), y: n(h / 2 - (north(lat) - north(v.lat)) * scale) };
}

/** Centre and zoom that make a Google map of this size show exactly the same ground as the picture. */
export function camera(key: CircuitKey, width: number, height: number): { center: { lat: number; lng: number }; zoom: number } {
  const v = VIEWS[key][width >= height ? "wide" : "tall"];
  return { center: { lat: v.lat, lng: v.lng }, zoom: Math.log2((360 * Math.max(width, 1)) / (256 * v.span)) };
}

/** Temples whose exact spot isn't known, so a close-up would point at the wrong building. */
export const APPROXIMATE = new Set(["kunnathur-kailasanathar"]);

/** Reads an encoded polyline (five decimals). */
export function decodeRoad(road: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0;
  let lat = 0;
  let lng = 0;
  const next = () => {
    let shift = 0;
    let v = 0;
    let c: number;
    do {
      c = road.charCodeAt(i++) - 63;
      v |= (c & 31) << shift;
      shift += 5;
    } while (c >= 32);
    return v & 1 ? ~(v >> 1) : v >> 1;
  };
  while (i < road.length) {
    lat += next();
    lng += next();
    out.push([lat / 1e5, lng / 1e5]);
  }
  return out;
}

/** The road as an SVG path from the stay to the temple, and the point a little past half way. */
export function roadPath(key: CircuitKey, shape: Shape, place: MapPlace): { d: string; mid: { x: number; y: number }; long: boolean } {
  const p = [STAY_AT, ...decodeRoad(place.road), place.at].map((c) => project(key, shape, c));
  const steps = p.slice(1).map((b, i) => Math.hypot(b.x - p[i].x, b.y - p[i].y));
  const total = steps.reduce((a, b) => a + b, 0);
  let left = total * 0.55;
  let mid = p[0];
  for (let i = 0; i < steps.length; i++) {
    if (left <= steps[i]) {
      const k = steps[i] ? left / steps[i] : 0;
      mid = { x: n(p[i].x + (p[i + 1].x - p[i].x) * k), y: n(p[i].y + (p[i + 1].y - p[i].y) * k) };
      break;
    }
    left -= steps[i];
  }
  return { d: `M${p.map((c) => `${c.x} ${c.y}`).join("L")}`, mid, long: total > SIZE[shape].w * 0.12 };
}

export const PLACES: Record<string, MapPlace> = {
  "srivaikuntam-kallapiran": { at: [8.63116,77.9096], en: "Srivaikuntam", ta: "ஸ்ரீவைகுண்டம்", wide: [10,22,"b"], tall: [12,16,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKcCvQ@nEqAR[bAi@|GAz^{AhITfDg@jHyAhH}CtH_GzKuC`D}MrTaOtd@yGzHaRpMcLlDiEbCmOoTk@f@kNr@FhCWj@aCLNdB" },
  "natham-vijayasana-perumal": { at: [8.63702,77.92416], en: "Natham", ta: "நத்தம்", wide: [24,12,"b"], tall: [32,12,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKk@fCo@d@qRy@cPA_i@iI{IqCaGc@oM[gSn@eBW_C`AyBYoEVmBy@oId@gEkAkJc@iAu@gEg@gDbVhB`E{AxGSzLwEbI@z@nBdEi@|E\\vB`CbCRrFdFd]d@rK|AtJ" },
  "thirupuliyangudi-kaisina-vendhan": { at: [8.63974,77.93276], en: "Thirupuliyangudi", ta: "திருப்புளியங்குடி", wide: [44,14,"b"], tall: [54,16,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKk@fCo@d@qRy@cPA_i@iI{IqCaGc@oM[gSn@eBW_C`AyBYoEVmBy@oId@gEkAkJc@iAu@gEg@gDbVhB`E{AxGSzLwEbIpB`Gi@|E\\vB`CbCJpCqFJ" },
  "rettai-tirupathi-north": { at: [8.61202,77.97222], en: "Rettai Tirupathi (N)", ta: "இரட்டைத் திருப்பதி (வ)", wide: [59,40,"t"], tall: [66,32,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKk@fCo@d@qRy@cPA_i@iI{IqCaGc@r@wFhJkCpI}JdNiTjBwLlO_d@x@oJBw\\fAeJm@yOvBSp@zC" },
  "rettai-tirupathi-south": { at: [8.60929,77.97282], en: "Rettai Tirupathi (S)", ta: "இரட்டைத் திருப்பதி (தெ)", wide: [77,45,"t"], tall: [86,46,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKk@fCo@d@qRy@cPA_i@iI{IqCaGc@r@wFhJkClWg]tCwOlO_d@x@oJBw\\fAeJm@yOvBSf@|CfOqB" },
  "thenthiruperai-makara-nedunkuzhaikathar": { at: [8.6032,77.98599], en: "Thenthiruperai", ta: "தென்திருப்பேரை", wide: [90,64,"b"], tall: [88,70,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUbAqShB}GxBkx@GyMvAuMrO}^CaO}FKcAqHoDl@" },
  "perungulam-mayakoothar": { at: [8.6417,77.99397], en: "Perungulam", ta: "பெருங்குளம்", wide: [91,20,"b"], tall: [86,14,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKk@fCo@d@qRy@cPA_i@iI{IqCaGc@r@wFhJkClWg]tCwOlO_d@x@oJBw\\jA_P_BcQdBqKI}E{BwDsIqHkGgRgFmKiSoHuD}B}AwBcAcCoAyJeAoBo@iIgC{FJuEq@yKoDm@uE?mS|@yLkBoMz@mGw@eHxAuLL}@dA_LXi@~Im@n@" },
  "thirukolur-vaithamanidhi-perumal": { at: [8.59676,77.95772], en: "Thirukolur", ta: "திருக்கோளூர்", wide: [69,80,"r"], tall: [66,80,"b"], road: "eans@kiyzMBl@pA@AfD" },
  "alwarthirunagari-adinathar": { at: [8.60706,77.93816], en: "Alwarthirunagari", ta: "ஆழ்வார்திருநகரி", wide: [34,54,"t"], tall: [23,75,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKcCvQ@nEqAR[bAi@|GA~LlBKEkBbFQM_D" },
  "papanasam-papanasanathar": { at: [8.71349,77.3687], en: "Papanasam", ta: "பாபநாசம்", wide: [8,16,"b"], tall: [11,24,"b"], road: "eans@kiyzM{t@{@mGne@~@xd@kOprBwt@j|AmnAnt@mWjfAnIfi@z@bh@pExJyB|OeNpa@}n@~b@gc@tt@qEhQZ`k@aTnm@gNxPOlQwGtFqPQslAd`Acd@by@k|@v|@iu@rlAspAb|Ama@~{@lQdr@rCty@qk@l_AuDrUn`AjK`bAtUsc@ng@`w@zjAt}@dg@l^`l@`Vxx@ra@pl@|D`iBtIlUpMtnAdYra@SzUdIjQdBzZ}NhfBOhu@sSjmAo[jzAu_@`x@}Gxl@_NhIbCtIuAxe@{Ovc@fIja@kJ|n@ka@ld@cHz^Pdx@yIbrAfPlWdUfExYfPtC`k@oBtX{DfLwVgBoyBfwAcCjgBkQrw@Ft]oT`lAvAreA}a@zlD]t~@fIxL" },
  "cheranmahadevi-kailasanathar": { at: [8.69987,77.57568], en: "Cheranmahadevi", ta: "சேரன்மகாதேவி", wide: [23,15,"b"], tall: [28,14,"b"], road: "eans@kiyzM{t@{@mGne@~@xd@kOprBwt@j|AmnAnt@mWjfAnIfi@z@bh@pExJyB|OeNpa@}n@~b@gc@tt@qEhQZ`k@aTnm@gNxPOlQwGtFqPQslAd`Acd@by@k|@v|@iu@rlAirAj~Ay_@`z@nQzq@rCty@qk@l_AoD~Wme@bEkIlLqFbpA}JfT~ErvClU`JgKvuA`DtG_H~Ia@xJxIr[lMv@rAlRfTjp@KnKfFvAdo@phArFjy@|ExvC{OhgC]faBhdCvIYqp@iw@wDOcKaC@" },
  "kodaganallur-kailasanathar": { at: [8.69821,77.58953], en: "Kodaganallur", ta: "கோடகநல்லூர்", wide: [38,13,"b"], tall: [24,62,"b"], road: "eans@kiyzM{t@{@mGne@~@xd@kOprBwt@j|AmnAnt@mWjfAnIfi@z@bh@pExJyB|OeNpa@}n@~b@gc@tt@qEhQZ`k@aTnm@gNxPOlQwGtFqPQslAd`Acd@by@k|@v|@iu@rlAirAj~Ay_@`z@nQzq@rCty@qk@l_AoD~Wme@bEkIlLqFbpA}JfT~ErvClU`JgKvuA`DtG_H~Ia@xJxIr[lMv@rAlRfTjp@KnKfFvAlq@loAhKnhEqHf}AdjApGBeF" },
  "kunnathur-kailasanathar": { at: [8.69098,77.67631], en: "Kunnathur", ta: "குன்னத்தூர்", wide: [47,62,"b"], tall: [46,26,"b"], road: "eans@kiyzM{t@{@mGne@~@xd@kOprBwt@j|AmnAnt@mWjfAnIfi@z@bh@pExJyB|OeNpa@}n@~b@gc@tt@qEhQZ`k@aTnm@gNxPOlQwGtFqPQslAd`Acd@by@k|@v|@iu@rlAirAj~Ay_@`z@nQzq@rCty@qk@l_AoD~Wme@bEqHrIkG|rA}JfT~ErvCrTfHQjLzJlBnBnLz^zP`Tj]dN~FrV_CnIqJ`C_Pp^n@~GeLzf@DhFlFbCpR" },
  "murappanadu-kailasanathar": { at: [8.72243,77.83085], en: "Murappanadu", ta: "முறப்பநாடு", wide: [58,11,"b"], tall: [64,12,"b"], road: "eans@kiyzM{t@{@mGne@~@xd@qLfiBqw@teBei@pZmOoTwOzA_@sE}TKwBl]iUj\\}I`_@ie@|Ha[_OaIpl@~CrOxLdJj@nOir@bYkQMsbAvnAmc@j[au@rIo~Alc@eiBtPpUle@tGzhBca@_EiJCoCvEmMyA" },
  "srivaikuntam-kailasanathar": { at: [8.63596,77.91397], en: "Srivaikuntam", ta: "ஸ்ரீவைகுண்டம்", wide: [74,20,"b"], tall: [70,30,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUmGne@~@xd@g@nKcCvQ@nEqAR[bAi@|GAz^{AhITfDg@jHyAhH}CtH_GzKuC`D}MrTaOtd@cDlEwU~PcLlDiEbCmOoTk@f@kNr@QkEoM]cA}EyQYuAkAq@z@MfB" },
  "thenthiruperai-kailasanathar": { at: [8.60455,77.99051], en: "Thenthiruperai", ta: "தென்திருப்பேரை", wide: [80.5,80,"b"], tall: [60,78,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUbAqShB}GxBkx@GyMvAuMrO}^Vg_@oPUs@}N" },
  "rajapathy-kailasanathar": { at: [8.61217,78.02875], en: "Rajapathy", ta: "ராஜபதி", wide: [93,76,"b"], tall: [88,74,"b"], road: "eans@kiyzMBl@iAA{ZeDuTrAcAUbAqShB}Gx@qR~@yd@GyMjBeOxK_XzAoB`@ea@kVCh@~Gy[fAqIkFkHkCuCSmJaFwL{GqD{EbEy^g@oJwEcR`BoQ`DgQm@yD\\wK]sX~Cya@Lk\\lLWvBt@~F\\g@qIcAqC@mFbAoB" },
  "saendha-poomangalam-kailasanathar": { at: [8.63248,78.08249], en: "Saendha Poomangalam", ta: "சேர்ந்தபூமங்கலம்", wide: [91,24,"b"], tall: [88,22,"b"], road: "eans@kiyzM{t@{@~GudB`Ruk@`@ea@kVCh@~Gy[fAkv@eb@bEy^_Gs]bGwc@pAwgAcu@S_AoG`HiNeFyQdA}dArGqUsBag@oLej@UkXa]k|@bu@cOuDoJuHoBoCaYyJMkPmRsM}B^mE" },
};
