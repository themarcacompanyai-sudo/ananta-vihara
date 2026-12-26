/**
 * Small temple photographs for the map and the trip road map, used until a cover photo is added in
 * the admin. From Wikimedia Commons, cropped; each needs its credit shown wherever it is used.
 * Murappanadu and the Thenthiruperai Kailasanathar temple have no freely licensed photo yet.
 */
export interface PhotoCredit {
  by: string;
  licence: string;
  licenceUrl: string;
  source: string;
}

export const TEMPLE_PHOTOS: Record<string, PhotoCredit> = {
  "rettai-tirupathi-north": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Aravinda_Lochanar_temple2.jpg" },
  "rettai-tirupathi-south": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Devapiran_temple4.jpg" },
  "alwarthirunagari-adinathar": { by: "Madhavan. A", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Alwarthirunagari_Perumal_Temple_01.jpg" },
  "thenthiruperai-makara-nedunkuzhaikathar": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Then_Thirupperai3.jpg" },
  "perungulam-mayakoothar": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Thirukulandhai5.jpg" },
  "srivaikuntam-kallapiran": { by: "sowrirajan s", licence: "CC BY 2.0", licenceUrl: "https://creativecommons.org/licenses/by/2.0", source: "https://commons.wikimedia.org/wiki/File:Srivaikundam_Temple.jpg" },
  "thirupuliyangudi-kaisina-vendhan": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Thirupuliyangudi3.jpg" },
  "natham-vijayasana-perumal": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Varagunamangai1.jpg" },
  "thirukolur-vaithamanidhi-perumal": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Thirukkolur3.jpg" },
  "cheranmahadevi-kailasanathar": { by: "Booradleyp1", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Cheranmahadevi_Ammainathar_Temple7.jpg" },
  "srivaikuntam-kailasanathar": { by: "Ssriram mt", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Kailasanathar_srivaikuntam1.jpg" },
  "kodaganallur-kailasanathar": { by: "Booradleyp1", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Kodaganallur_Kailasanathar_Temple1.jpg" },
  "kunnathur-kailasanathar": { by: "Booradleyp1", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Kunnathur_Kotha_parameswarar_temple_1.jpg" },
  "papanasam-papanasanathar": { by: "MaRISELVAM", licence: "CC BY 3.0", licenceUrl: "https://creativecommons.org/licenses/by/3.0", source: "https://commons.wikimedia.org/wiki/File:Vanatheertham_falls_2007.jpg" },
  "rajapathy-kailasanathar": { by: "Booradleyp1", licence: "CC BY-SA 4.0", licenceUrl: "https://creativecommons.org/licenses/by-sa/4.0", source: "https://commons.wikimedia.org/wiki/File:Rajapathi_Kailasanathar_Temple.jpg" },
  "saendha-poomangalam-kailasanathar": { by: "பா.ஜம்புலிங்கம்", licence: "CC0", licenceUrl: "https://creativecommons.org/publicdomain/zero/1.0/deed.en", source: "https://commons.wikimedia.org/wiki/File:Sernthapoomangalamkailasanathatemple.jpg" },
};

export const templePhoto = (slug: string | undefined): string | null => (slug && TEMPLE_PHOTOS[slug] ? `/images/map/temples/${slug}.webp` : null);

/** The same photograph, larger, for the temple's own page. */
export const largeTemplePhoto = (slug: string): string | null => (TEMPLE_PHOTOS[slug] ? `/images/temples/${slug}.webp` : null);
