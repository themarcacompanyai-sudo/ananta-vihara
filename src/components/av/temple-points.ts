/**
 * Five points about each temple for the box on its page. Written from the sources listed with each
 * one; legends are worded as tradition. Where a source looked mixed up or sources disagreed (towers,
 * postures, dates), the detail is left out.
 */
export interface TemplePoints {
  en: readonly string[];
  ta: readonly string[];
  sources: readonly { title: string; url: string }[];
}

const wiki = (title: string) => ({ title: `Wikipedia: ${title}`, url: `https://en.wikipedia.org/wiki/${title.replaceAll(" ", "_")}` });
const district = (page: string) => ({ title: "Tirunelveli District, Government of Tamil Nadu", url: `https://tirunelveli.nic.in/${page}/` });
const survey = (path: string) => ({ title: "TN Temples Project", url: `https://tntemplesproject.in/${path}/` });

export const TEMPLE_POINTS: Record<string, TemplePoints> = {
  "srivaikuntam-kallapiran": {
    en: [
      "One of the 108 Divya Desams, praised by the saint-poet Nammalvar.",
      "Its nine-tier gateway tower rises about 110 feet (34 m).",
      "Vishnu stands here, with the serpent Adishesha spread over his head like a parasol.",
      "Tradition says he took the form of a robber who had prayed to him, and so came to be called Kallapiran.",
      "The Thiruvengadamudayan hall is known for its life-size 16th-century stone sculptures.",
    ],
    ta: [
      "நம்மாழ்வார் பாடிய 108 திவ்ய தேசங்களில் ஒன்று.",
      "ஒன்பது நிலை ராஜகோபுரம் சுமார் 110 அடி (34 மீ) உயரம் கொண்டது.",
      "இங்கு பெருமாள் நின்ற கோலத்தில் அருள்கிறார்; ஆதிசேஷன் அவர் தலைக்கு மேல் குடையாக நிற்கிறார்.",
      "தம்மை வேண்டிய ஒரு கள்வனின் உருவில் பெருமாள் வந்ததால் ‘கள்ளப்பிரான்’ என்ற பெயர் வந்தது என்பது மரபு.",
      "திருவேங்கடமுடையான் மண்டபத்தில் 16-ஆம் நூற்றாண்டின் ஆளுயரக் கற்சிற்பங்கள் உள்ளன.",
    ],
    sources: [wiki("Srivaikuntanathan Perumal temple")],
  },
  "natham-vijayasana-perumal": {
    en: [
      "One of the 108 Divya Desams, also known as Thiruvaragunamangai.",
      "Vishnu is seated here as Vijayasana Perumal, with a consort on either side.",
      "The goddess is worshipped as Varagunavalli.",
      "A five-tier gateway tower rises behind a granite hall of sixteen pillars.",
      "Tradition says the sage Vedavit did penance here until Vishnu appeared to him.",
    ],
    ta: [
      "108 திவ்ய தேசங்களில் ஒன்று; திருவரகுணமங்கை என்றும் அழைக்கப்படுகிறது.",
      "பெருமாள் விஜயாசனப் பெருமாளாக, இருபுறமும் தேவியருடன் அமர்ந்த கோலத்தில் அருள்கிறார்.",
      "தாயார் வரகுணவல்லி என்ற பெயரில் வழிபடப்படுகிறார்.",
      "பதினாறு தூண்கள் கொண்ட கருங்கல் மண்டபத்துக்குப் பின்னால் ஐந்து நிலை கோபுரம் உயர்ந்து நிற்கிறது.",
      "வேதவித் முனிவர் இங்கு தவம் செய்து பெருமாளின் தரிசனம் பெற்றார் என்பது மரபு.",
    ],
    sources: [wiki("Thiruvaragunamangai Perumal Temple")],
  },
  "thirupuliyangudi-kaisina-vendhan": {
    en: [
      "One of the 108 Divya Desams, on the Tiruchendur–Tirunelveli route beside the Thamirabarani.",
      "From the navel of the great image of Vishnu rises a lotus stalk that carries Brahma.",
      "The feet of the Lord can be seen from the passage of the temple.",
      "Tradition says Vishnu brought the earth goddess Bhudevi back from the netherworld and restored life, and so is called Bhumipalar, guardian of the earth.",
      "The goddess is worshipped as Pulingudivalli.",
    ],
    ta: [
      "திருச்செந்தூர்–திருநெல்வேலி வழியில், தாமிரபரணிக் கரையில் உள்ள திவ்ய தேசம்.",
      "பெருமாளின் பெரிய திருமேனியின் நாபியிலிருந்து எழும் தாமரைத் தண்டில் பிரம்மா காட்சி தருகிறார்.",
      "கோயிலின் சுற்றுப் பாதையிலிருந்து பெருமாளின் திருவடியைத் தரிசிக்கலாம்.",
      "பாதாளம் சென்ற பூதேவியை மீண்டும் அழைத்து வந்து உலகைக் காத்ததால் பெருமாளுக்கு ‘பூமிபாலர்’ என்ற பெயர் வந்தது என்பது மரபு.",
      "தாயார் புளிங்குடிவல்லி என்ற பெயரில் வழிபடப்படுகிறார்.",
    ],
    sources: [wiki("Thirupuliyangudi Perumal Temple")],
  },
  "rettai-tirupathi-north": {
    en: [
      "One of two temples standing side by side, together called Rettai Tirupathi, the twin Tirupathi.",
      "Vishnu is worshipped here as Aravindalochanar, the Lord linked with the lotus.",
      "Tradition says he followed the sage Suprabha from a lotus pond, and stayed here at the sage’s request.",
      "The Ashwin twins are also said to have prayed here, which gave the Ashvini Tirtha tank its name.",
      "The entrance is flat, without the tall tower seen at most South Indian temples.",
    ],
    ta: [
      "அருகருகே அமைந்த இரண்டு கோயில்களில் ஒன்று; இரண்டும் சேர்ந்து ‘இரட்டைத் திருப்பதி’ எனப்படுகின்றன.",
      "பெருமாள் இங்கு தாமரையோடு தொடர்புடைய அரவிந்தலோசனராக வழிபடப்படுகிறார்.",
      "தாமரைக் குளத்திலிருந்து சுப்ரபர் முனிவரைப் பின்தொடர்ந்த பெருமாள், அவர் வேண்டியதால் இங்கேயே தங்கினார் என்பது மரபு.",
      "அசுவினி தேவர்களும் இங்கு வழிபட்டதாகவும், அதனால் தீர்த்தத்துக்கு ‘அசுவினி தீர்த்தம்’ என்ற பெயர் வந்ததாகவும் கூறப்படுகிறது.",
      "பெரும்பாலான தென்னிந்தியக் கோயில்களைப் போல உயர்ந்த கோபுரம் இன்றி, நுழைவாயில் தட்டையாக உள்ளது.",
    ],
    sources: [wiki("Irattai Thiruppathy")],
  },
  "rettai-tirupathi-south": {
    en: [
      "The second of the twin temples of Rettai Tirupathi, next to the Aravindalochanar temple.",
      "Vishnu is worshipped here as Devapiran, because tradition says he appeared to the sage Suprabha together with the devas.",
      "The place is also called Tholaivillimangalam. The sage is said to have found a balance and a bow here, which turned back into a couple freed from a curse.",
      "Both temples are among the Divya Desams praised by Nammalvar.",
      "The entrance is flat, without the tall tower seen at most South Indian temples.",
    ],
    ta: [
      "இரட்டைத் திருப்பதியின் இரண்டாவது கோயில்; அரவிந்தலோசனர் கோயிலுக்கு அருகில் உள்ளது.",
      "சுப்ரபர் முனிவருக்குத் தேவர்களுடன் காட்சி தந்ததால் பெருமாள் ‘தேவபிரான்’ என அழைக்கப்படுகிறார் என்பது மரபு.",
      "இத்தலத்துக்குத் தொலைவில்லிமங்கலம் என்ற பெயரும் உண்டு. முனிவர் இங்கு கண்டெடுத்த துலாக்கோலும் வில்லும் சாபம் நீங்கிய தம்பதியராக மாறின என்று கூறப்படுகிறது.",
      "இரண்டு கோயில்களும் நம்மாழ்வார் பாடிய திவ்ய தேசங்கள்.",
      "பெரும்பாலான தென்னிந்தியக் கோயில்களைப் போல உயர்ந்த கோபுரம் இன்றி, நுழைவாயில் தட்டையாக உள்ளது.",
    ],
    sources: [wiki("Irattai Thiruppathy")],
  },
  "thenthiruperai-makara-nedunkuzhaikathar": {
    en: [
      "One of the 108 Divya Desams, on the southern bank of the Thamirabarani.",
      "The Lord’s name refers to his fish-shaped earrings, the makara kundala.",
      "Tradition says Bhudevi found the earrings while praying in the river, and offered them to Vishnu.",
      "The goddess is worshipped as Tiruperai Nachiyar.",
      "The same village also has a Nava Kailayam temple, so you can visit both circuits here.",
    ],
    ta: [
      "தாமிரபரணியின் தென்கரையில் உள்ள திவ்ய தேசம்.",
      "பெருமாளின் பெயர் அவர் அணிந்துள்ள மீன் வடிவக் காதணிகளை (மகர குண்டலம்) குறிக்கிறது.",
      "ஆற்றில் வழிபட்டபோது கிடைத்த அந்தக் குண்டலங்களை பூதேவி பெருமாளுக்கு அர்ப்பணித்தார் என்பது மரபு.",
      "தாயார் திருப்பேரை நாச்சியார் என்ற பெயரில் வழிபடப்படுகிறார்.",
      "இதே ஊரில் ஒரு நவ கைலாயக் கோயிலும் உள்ளது; இரண்டையும் ஒரே இடத்தில் தரிசிக்கலாம்.",
    ],
    sources: [wiki("Makara Nedunkuzhaikathar Temple")],
  },
  "perungulam-mayakoothar": {
    en: [
      "One of the 108 Divya Desams, known in the hymns as Tirukulandhai.",
      "Tradition says Vishnu danced on the head of an asura to rescue a devotee’s wife. That is why he is called Mayakoothar, the wondrous dancer.",
      "Four consorts are honoured here: Sridevi, Bhudevi, Niladevi and Kamaladevi.",
      "Kamaladevi is said to have done penance here as a young girl to win Vishnu as her husband.",
      "The gateway tower has three tiers, and the temple has two enclosures.",
    ],
    ta: [
      "108 திவ்ய தேசங்களில் ஒன்று; பாசுரங்களில் திருக்குளந்தை என்று அழைக்கப்படுகிறது.",
      "ஒரு பக்தரின் மனைவியை மீட்க அசுரனின் தலைமேல் பெருமாள் நடனமாடினார் என்பது மரபு; அதனால் ‘மாயக்கூத்தர்’ என்ற பெயர் வந்தது.",
      "ஸ்ரீதேவி, பூதேவி, நீளாதேவி, கமலாதேவி என நான்கு தேவியர் இங்கு வழிபடப்படுகின்றனர்.",
      "பெருமாளைக் கணவராக அடைய கமலாதேவி சிறுமியாக இருந்தபோதே இங்கு தவம் செய்தார் என்று கூறப்படுகிறது.",
      "மூன்று நிலை கோபுரமும் இரண்டு பிரகாரங்களும் கொண்ட கோயில்.",
    ],
    sources: [wiki("Srinivasa Perumal Temple, Tirukulandhai")],
  },
  "thirukolur-vaithamanidhi-perumal": {
    en: [
      "One of the 108 Divya Desams, and the birthplace of the saint Madhurakavi Alvar.",
      "Vishnu reclines facing east, with a grain measure (marakkal) as his pillow.",
      "He looks at his left palm, as if watching over the treasure in his care.",
      "Tradition says Kubera, lord of wealth, regained his riches by doing penance here.",
      "The ten-day Avani festival (August–September) ends with the temple car procession.",
    ],
    ta: [
      "108 திவ்ய தேசங்களில் ஒன்று; மதுரகவி ஆழ்வார் பிறந்த தலம்.",
      "பெருமாள் கிழக்கு நோக்கி, மரக்காலைத் தலையணையாகக் கொண்டு சயனித்த கோலத்தில் அருள்கிறார்.",
      "தம் காப்பில் உள்ள நிதியைக் கவனிப்பது போல இடது உள்ளங்கையைப் பார்த்தபடி காட்சி தருகிறார்.",
      "செல்வத்தின் அதிபதி குபேரன் இங்கு தவம் செய்து இழந்த செல்வத்தை மீண்டும் பெற்றார் என்பது மரபு.",
      "பத்து நாள் ஆவணித் திருவிழா (ஆகஸ்ட்–செப்டம்பர்) தேரோட்டத்துடன் நிறைவடைகிறது.",
    ],
    sources: [wiki("Vaithamanidhi Perumal Temple")],
  },
  "alwarthirunagari-adinathar": {
    en: [
      "Revered as the birthplace of Nammalvar, the foremost of the twelve Alvars.",
      "An ancient tamarind tree stands in the temple. Tradition says Nammalvar meditated in its hollow for sixteen years.",
      "Vishnu stands here as Adinathar, with his feet below the ground.",
      "The gateway tower rises about 95 feet (29 m), and 48 composite pillars carry fine sculptures.",
      "In Vaikasi (May–June) all nine Nava Tirupati deities come here on Garuda mounts for the Garuda Sevai.",
    ],
    ta: [
      "பன்னிரு ஆழ்வார்களில் முதன்மையான நம்மாழ்வாரின் அவதாரத் தலமாகப் போற்றப்படுகிறது.",
      "கோயிலில் பழமையான புளியமரம் உள்ளது; அதன் பொந்தில் நம்மாழ்வார் பதினாறு ஆண்டுகள் தியானத்தில் இருந்தார் என்பது மரபு.",
      "பெருமாள் ஆதிநாதராக நின்ற கோலத்தில், திருவடிகள் பூமிக்குள் மறைந்த நிலையில் அருள்கிறார்.",
      "கோபுரம் சுமார் 95 அடி (29 மீ) உயரம்; 48 கூட்டுத் தூண்களில் நுட்பமான சிற்பங்கள் உள்ளன.",
      "வைகாசியில் (மே–ஜூன்) ஒன்பது நவ திருப்பதிப் பெருமாள்களும் கருட வாகனத்தில் இங்கு எழுந்தருளும் கருட சேவை நடைபெறுகிறது.",
    ],
    sources: [wiki("Adinatha Perumal Temple"), wiki("Nava Tirupati")],
  },
  "papanasam-papanasanathar": {
    en: [
      "The first of the nine Nava Kailayam temples.",
      "A seven-tier gateway tower marks the entrance.",
      "Tradition says the sage Agasthya saw the wedding of Shiva and Parvati from here.",
      "The name means the place where sin is destroyed. Indra is said to have been freed of his here.",
      "Women grind turmeric on a stone before the shrine of the goddess Ulagammai, for use in her worship.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் முதல் தலம்.",
      "ஏழு நிலை ராஜகோபுரம் நுழைவாயிலில் உயர்ந்து நிற்கிறது.",
      "சிவன்–பார்வதி திருமணக் காட்சியை அகத்திய முனிவர் இங்கிருந்தே கண்டார் என்பது மரபு.",
      "பாவம் நாசமாகும் இடம் என்பதே ஊர்ப் பெயரின் பொருள்; இந்திரனின் பாவம் இங்கு நீங்கியதாகக் கூறப்படுகிறது.",
      "உலகம்மை சன்னதியின் முன் உள்ள கல்லில் பெண்கள் வழிபாட்டுக்காக மஞ்சள் அரைக்கின்றனர்.",
    ],
    sources: [wiki("Papanasanathar Temple")],
  },
  "cheranmahadevi-kailasanathar": {
    en: [
      "The second of the nine Nava Kailayam temples, also called the Ammainathar temple.",
      "Tradition says two poor sisters who traded in rice saved up to build it.",
      "They are said to have lit a coconut as a lamp for Shiva, and devotees still offer coconut lamps today.",
      "A carving on one of the pillars shows the sisters preparing rice.",
      "The goddess is Avudaiamman, and the sacred tree is the banyan.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் இரண்டாவது; அம்மைநாதர் கோயில் என்றும் அழைக்கப்படுகிறது.",
      "நெல், அரிசி வியாபாரம் செய்த இரண்டு ஏழைச் சகோதரிகள் சேமித்துக் கட்டிய கோயில் என்பது மரபு.",
      "அவர்கள் தேங்காயில் விளக்கேற்றிச் சிவனை உபசரித்ததாகக் கூறப்படுகிறது; பக்தர்கள் இன்றும் தேங்காய் விளக்கு ஏற்றுகின்றனர்.",
      "சகோதரிகள் அரிசி தயாரிக்கும் காட்சி ஒரு தூணில் செதுக்கப்பட்டுள்ளது.",
      "அம்பாள் ஆவுடையம்மன்; தல விருட்சம் ஆலமரம்.",
    ],
    sources: [district("arulmigu-ammanatha-swamy-temple-cheranmahadevi"), survey("2016/12/24/ammainathar-cheranmahadevi-tirunelveli")],
  },
  "kodaganallur-kailasanathar": {
    en: [
      "The third of the nine Nava Kailayam temples.",
      "The lingam is so large that an eight-yard veshti is needed to dress it.",
      "The village is said to be named after the serpent king Karkotaka, who prayed here for release.",
      "Vinayaka and Murugan guard the sanctum, in place of the usual door guardians.",
      "Devotees who hope to marry soon offer a thali to Nandi.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் மூன்றாவது.",
      "லிங்கம் மிகப் பெரியது; அதற்கு அணிவிக்க எட்டு கஜ வேட்டி தேவைப்படுகிறது.",
      "இங்கு வழிபட்டு விமோசனம் பெற்ற கார்க்கோடகன் என்ற நாகராஜனின் பெயரால் ஊர்ப் பெயர் அமைந்ததாகக் கூறப்படுகிறது.",
      "வழக்கமான துவாரபாலகர்களுக்குப் பதிலாக விநாயகரும் முருகனும் கருவறை வாயிலில் உள்ளனர்.",
      "விரைவில் திருமணம் நடக்க வேண்டுபவர்கள் நந்திக்குத் தாலி சாற்றி வழிபடுகின்றனர்.",
    ],
    sources: [survey("2016/12/24/kailasanathar-kodaganallur-tirunelveli"), district("arulmigu-kailasanathar-temple-kodaganallur")],
  },
  "kunnathur-kailasanathar": {
    en: [
      "The fourth of the nine Nava Kailayam temples. Shiva is also called Kotha Parameswarar here.",
      "A serpent mark can be seen on the lingam, which is rare.",
      "Inscriptions date the temple to the 13th century, and record a gift by King Veera Pandian for daily worship.",
      "A stone land measure kept here was once used to settle land disputes.",
      "The image of Arumuga Nainar (Murugan) and its arch are carved from a single stone.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் நான்காவது; இங்கு சிவன் கோதபரமேஸ்வரர் என்றும் அழைக்கப்படுகிறார்.",
      "லிங்கத் திருமேனியில் பாம்பின் அடையாளம் உள்ளது; இது அரிதானது.",
      "கல்வெட்டுகளின்படி 13-ஆம் நூற்றாண்டுக் கோயில்; தினசரி பூஜைக்கு வீரபாண்டிய மன்னர் அளித்த கொடையும் பதிவாகியுள்ளது.",
      "நிலத் தகராறுகளைத் தீர்க்கப் பயன்பட்ட நில அளவுகோல் இங்கு உள்ளது.",
      "ஆறுமுக நயினார் (முருகன்) சிலையும் திருவாசியும் ஒரே கல்லில் செதுக்கப்பட்டவை.",
    ],
    sources: [district("arulmigu-gothaparameshwarar-temple-kunnathur"), survey("2016/12/24/gotha-parameswarar-kunnathur-tirunelveli")],
  },
  "murappanadu-kailasanathar": {
    en: [
      "The fifth of the nine Nava Kailayam temples.",
      "The Thamirabarani turns from north to south here, so the spot is called Dakshina Ganga, the Ganga of the south.",
      "Tradition says a Chola princess born with a horse’s face was healed after bathing in the river here.",
      "Nandi is said to have taken on that face, and still has the look of a horse.",
      "Both door guardians of the sanctum are Vinayakas, which is unusual.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் ஐந்தாவது.",
      "தாமிரபரணி இங்கு வடக்கிலிருந்து தெற்காகப் பாய்வதால் ‘தட்சிண கங்கை’ என்று அழைக்கப்படுகிறது.",
      "குதிரை முகத்துடன் பிறந்த சோழ இளவரசி இங்கு ஆற்றில் நீராடி நலம் பெற்றார் என்பது மரபு.",
      "அந்த முகத்தை நந்தி ஏற்றுக்கொண்டதாகக் கூறப்படுகிறது; இன்றும் நந்தி குதிரை முகச் சாயலுடன் உள்ளது.",
      "கருவறையின் இரண்டு துவாரபாலகர்களும் விநாயகராகவே இருப்பது இக்கோயிலின் தனிச்சிறப்பு.",
    ],
    sources: [district("arulmigu-kailasanathar-temple-murappanadu"), survey("2016/12/25/kailasanathar-murappanadu-tirunelveli")],
  },
  "srivaikuntam-kailasanathar": {
    en: [
      "The sixth of the nine Nava Kailayam temples.",
      "Srivaikuntam is the birthplace of the saint-poet Kumaraguruparar.",
      "Nataraja is covered in sandal paste here, and is called Sandana Sabapathi.",
      "The Nataraja hall has pillars carved with yalis, and sculptures from the Nayak period.",
      "Bhoothanathar, a wooden image, guards the temple. The staff once left the temple keys with him.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் ஆறாவது.",
      "ஸ்ரீவைகுண்டம் குமரகுருபரர் பிறந்த ஊர்.",
      "இங்கு நடராஜர் சந்தனக் காப்புடன் ‘சந்தன சபாபதி’ என்று அழைக்கப்படுகிறார்.",
      "நடராஜர் மண்டபத்தில் யாளித் தூண்களும் நாயக்கர் காலச் சிற்பங்களும் உள்ளன.",
      "மரத்தால் ஆன பூதநாதர் கோயிலின் காவல் தெய்வம்; முற்காலத்தில் கோயில் சாவிகள் அவரிடமே ஒப்படைக்கப்பட்டன என்று கூறப்படுகிறது.",
    ],
    sources: [wiki("Kailasanathar Temple, Srivaikuntam")],
  },
  "thenthiruperai-kailasanathar": {
    en: [
      "The seventh of the nine Nava Kailayam temples.",
      "In the shrine of the nine planets, Surya, Chandra, Guru and Sukra ride horses.",
      "Kala Bhairava holds weapons in six hands, and is shown without his usual dog.",
      "A coconut with a horn-like growth is kept in the shrine of the goddess.",
      "The goddess is worshipped as Azhagiya Ponnammai.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் ஏழாவது.",
      "நவக்கிரக சன்னதியில் சூரியன், சந்திரன், குரு, சுக்கிரன் ஆகிய நால்வரும் குதிரை வாகனத்தில் உள்ளனர்.",
      "கால பைரவர் ஆறு கைகளில் ஆயுதம் ஏந்தி, நாய் வாகனம் இல்லாமல் காட்சி தருகிறார்.",
      "அம்மன் சன்னதியில் கொம்பு முளைத்த தேங்காய் உள்ளது.",
      "அம்பாள் அழகிய பொன்னம்மை என்ற பெயரில் வழிபடப்படுகிறார்.",
    ],
    sources: [
      { title: "Wikipedia (Tamil): தென்திருப்பேரை கைலாசநாதர் கோயில்", url: "https://ta.wikipedia.org/wiki/தென்திருப்பேரை_கைலாசநாதர்_கோயில்" },
      district("arulmigu-kailasanathar-temple-thenthirupperai"),
    ],
  },
  "rajapathy-kailasanathar": {
    en: [
      "The eighth of the nine Nava Kailayam temples.",
      "A great flood of the Thamirabarani destroyed the old temple centuries ago. Devotees have rebuilt it in recent decades.",
      "The lingam is set on four wheels, like a chariot.",
      "In one shrine all nine planets are represented by lingams.",
      "Farmers pray here for a good harvest.",
    ],
    ta: [
      "ஒன்பது நவ கைலாயத் தலங்களில் எட்டாவது.",
      "பல நூற்றாண்டுகளுக்கு முன் தாமிரபரணி வெள்ளத்தில் பழைய கோயில் அழிந்தது; அண்மைக் காலத்தில் பக்தர்கள் மீண்டும் கட்டியுள்ளனர்.",
      "லிங்கம் தேரைப் போல நான்கு சக்கரங்களுடன் அமைந்துள்ளது.",
      "ஒரு சன்னதியில் ஒன்பது கிரகங்களும் லிங்க வடிவில் உள்ளன.",
      "நல்ல விளைச்சலுக்காக விவசாயிகள் இங்கு வழிபடுகின்றனர்.",
    ],
    sources: [survey("2016/12/23/kailasanathar-rajapathy-thoothukudi"), district("arulmigu-kailasanathar-temple-rajapathy")],
  },
  "saendha-poomangalam-kailasanathar": {
    en: [
      "The ninth and last of the Nava Kailayam temples, close to where the Thamirabarani meets the sea.",
      "Tradition says the last of nine flowers floated down the river by the sage Agasthya came to rest here.",
      "The tower above the sanctum has a rare carving of Kubera on an elephant with his two consorts.",
      "Murugan’s peacock faces right here, instead of the usual left.",
      "There are separate shrines for Sokkanathar and Meenakshi, as in Madurai.",
    ],
    ta: [
      "நவ கைலாயத் தலங்களில் ஒன்பதாவதும் கடைசியுமான தலம்; தாமிரபரணி கடலில் கலக்கும் இடத்துக்கு அருகில் உள்ளது.",
      "அகத்திய முனிவர் ஆற்றில் மிதக்கவிட்ட ஒன்பது மலர்களில் கடைசி மலர் இங்கு ஒதுங்கியது என்பது மரபு.",
      "கருவறை விமானத்தில், இரு தேவியருடன் யானை மீது அமர்ந்த குபேரனின் அரிய சிற்பம் உள்ளது.",
      "முருகனின் மயில் வழக்கமான இடப்புறத்துக்குப் பதிலாக வலப்புறம் நோக்கியுள்ளது.",
      "மதுரையைப் போல சொக்கநாதருக்கும் மீனாட்சிக்கும் தனித்தனிச் சன்னதிகள் உள்ளன.",
    ],
    sources: [survey("2016/12/24/kailasanathar-senthapoomangalam-thoothukudi"), district("arulmigu-kailasanathar-temple-serndhapoomangalam")],
  },
  "tiruchendur-subramaniya-swamy": {
    en: [
      "One of the Arupadai Veedu, the six sacred abodes of Murugan.",
      "The temple stands on the seashore, and its nine-tier gateway tower is about 157 feet (48 m) high.",
      "Tradition says Murugan defeated the asura Surapadman here. The Surasamharam festival re-enacts the victory.",
      "Devotees bathe in the sea, and then in the freshwater spring of Nali Kinaru nearby.",
      "Rows of pillars carved with yalis line the first enclosure.",
    ],
    ta: [
      "முருகனின் அறுபடை வீடுகளில் ஒன்று.",
      "கடற்கரையில் அமைந்த கோயில்; ஒன்பது நிலை கோபுரம் சுமார் 157 அடி (48 மீ) உயரம் கொண்டது.",
      "முருகன் சூரபத்மனை வென்ற தலம் என்பது மரபு; அந்த வெற்றி சூரசம்ஹாரத் திருவிழாவில் நிகழ்த்திக் காட்டப்படுகிறது.",
      "பக்தர்கள் கடலில் நீராடிய பின் அருகிலுள்ள நன்னீர் ஊற்றான நாழிக் கிணற்றில் நீராடுகின்றனர்.",
      "முதல் பிரகாரத்தில் யாளித் தூண்கள் வரிசையாக உள்ளன.",
    ],
    sources: [wiki("Subramaniya Swamy Temple, Tiruchendur")],
  },
};
