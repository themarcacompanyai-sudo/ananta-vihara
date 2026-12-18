export const collections = {
  "pilgrimage-guides": {
    category: "pilgrimage-guides",
    en: "Pilgrimage Guides",
    ta: "யாத்திரை வழிகாட்டிகள்",
    description: {
      en: "Choose a temple circuit and plan the order of your visits.",
      ta: "கோயில் தரிசன வரிசையைத் திட்டமிடுங்கள்.",
    },
  },
  "travel-guides": {
    category: "travel-tips",
    en: "Travel Guides",
    ta: "பயண வழிகாட்டிகள்",
    description: {
      en: "Prepare for the journey with transport and timing advice.",
      ta: "போக்குவரத்து மற்றும் நேரம் பற்றிய குறிப்புகள்.",
    },
  },
  destinations: {
    category: "local-experiences",
    en: "Destinations",
    ta: "சுற்றுலாத் தலங்கள்",
    description: {
      en: "Explore towns and local sights around Thirukolur.",
      ta: "திருக்கோளூரைச் சுற்றியுள்ள ஊர்களை அறியுங்கள்.",
    },
  },
};
export function sectionFor(category: string | null) {
  return (
    Object.entries(collections).find(([, c]) => c.category === category)?.[0] ??
    "journal"
  );
}
