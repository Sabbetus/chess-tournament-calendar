// Which Indian state a tournament is in, read from its free-text venue. India
// is the site's largest audience by far and people there search by city and
// state, but the source has no such field.
//
// Names are matched as whole words, longest first, in lower case. A name that
// exists in two states (Aurangabad, Bilaspur, Hamirpur, Pratapgarh) is left out:
// no page is better than a page listing the wrong tournaments.
const PLACES = {
  'Andhra Pradesh': 'anantapuramu|andhra pradesh|andhra|visakhapatnam|visakhaptnam|vizag|vijayawada|guntur|nellore|kurnool|tirupati|rajahmundry|rajamahendravaram|kakinada|kadapa|cuddapah|anantapur|anantapuram|ananthapuramu|guntakal|nandyal|ongole|eluru|chittoor|srikakulam|vizianagaram|machilipatnam|bhimavaram|tenali|narasaraopet|adoni|hindupur|proddatur|madanapalle|amalapuram|tadepalligudem|gudivada|mangalagiri|bapatla|chirala|palakollu|konaseema|anakapalli|anakapalle|dharmavaram|sri city',
  'Arunachal Pradesh': 'arunachal pradesh|arunachal|itanagar|naharlagun|pasighat|ziro|tawang',
  'Assam': 'jagiroad|karbi anglong|sribhumi|narayanpur assam|assam|guwahati|dibrugarh|silchar|jorhat|tezpur|nagaon|tinsukia|sivasagar|sibsagar|golaghat|barpeta|bongaigaon|dhubri|nalbari|bajali|pathsala|khumtai|goalpara|kokrajhar|lakhimpur assam|north lakhimpur|dhemaji|karimganj|hailakandi|diphu|hojai|lanka assam|morigaon|mangaldoi|duliajan|digboi|biswanath|udalguri|rangia|kaziranga',
  'Bihar': 'gaya bihar|bihar|patna|muzaffarpur|bhagalpur|darbhanga|purnia|purnea|begusarai|katihar|munger|chapra|chhapra|saharsa|sasaram|hajipur|siwan|motihari|bettiah|samastipur|madhubani|sitamarhi|kishanganj|araria|supaul|madhepura|khagaria|jamui|nawada|jehanabad|buxar|bhabua|gopalganj|bihar sharif|biharsharif|bodh gaya|bodhgaya|arrah',
  'Chandigarh': 'chandigarh',
  'Chhattisgarh': 'chhattisgarh|chattisgarh|chhatisgarh|raipur|bhilai|durg|korba|rajnandgaon|jagdalpur|raigarh|ambikapur|mungeli|dhamtari|mahasamund|kanker|kawardha|janjgir|bemetara|baloda bazar|dongargarh|dantewada|kondagaon',
  'Goa': 'goa|panaji|panjim|margao|madgaon|vasco da gama|mapusa|ponda|porvorim|bicholim|curchorem|canacona|sanquelim|quepem|calangute',
  'Gujarat': 'gujarat|ahmedabad|ahmadabad|amdavad|surat|vadodara|baroda|rajkot|bhavnagar|jamnagar|junagadh|gandhinagar|gandhidham|anand gujarat|nadiad|morbi|mehsana|bharuch|ankleshwar|navsari|valsad|vapi|bhuj|kutch|kachchh|porbandar|palanpur|himmatnagar|himatnagar|godhra|dahod|amreli|botad|surendranagar|veraval|gondal|modasa|vallabh vidyanagar|bardoli',
  'Haryana': 'haryana|gurugram|gurgaon|faridabad|panipat|ambala|karnal|hisar|hissar|rohtak|sonipat|sonepat|yamunanagar|panchkula|bhiwani|bahadurgarh|sirsa|jind|kaithal|kurukshetra|rewari|palwal|jhajjar|fatehabad|narnaul|mahendragarh|charkhi dadri|manesar|hansi',
  'Himachal Pradesh': 'himachal pradesh|himachal|shimla|dharamshala|dharamsala|dharmshala|kangra|solan|mandi hp|sundernagar|sundarnagar|kullu|manali|chamba|nahan|palampur|baddi|paonta sahib',
  'Jammu and Kashmir': 'jammu and kashmir|jammu & kashmir|j&k|jammu|srinagar|kashmir|anantnag|baramulla|udhampur|kathua|pulwama|kupwara|budgam|rajouri|poonch',
  'Jharkhand': 'jharkhand|ranchi|jamshedpur|dhanbad|bokaro|deoghar|hazaribagh|hazaribag|giridih|ramgarh|dumka|chaibasa|seraikela|adityapur|ghatshila|chakradharpur|daltonganj|medininagar|palamu|garhwa|gumla|lohardaga|simdega|koderma|godda|sahibganj|sahebganj|pakur|jamtara|khunti|latehar|jsca',
  'Karnataka': 'sarjapur|doddakannelli|hassan karnataka|karnataka|bengaluru|bangalore|banglore|mysuru|mysore|mangaluru|mangalore|hubballi|hubli|dharwad|belagavi|belgaum|shivamogga|shimoga|davanagere|davangere|ballari|bellary|tumakuru|tumkur|udupi|gulbarga|kalaburagi|bidar|raichur|koppal|gadag|mandya|chikkamagaluru|chikmagalur|kodagu|madikeri|coorg|bagalkot|bagalkote|vijayapura|bijapur karnataka|haveri|chitradurga|kolar|chikkaballapur|chikballapur|ramanagara|sirsi|karwar|uttara kannada|dakshina kannada|puttur|moodbidri|moodabidri|kundapura|kundapur|manipal|bhadravathi|hospet|hosapete|gangavathi|gokak|athani|chamarajanagar|yelahanka|whitefield|koramangala|hsr layout|jayanagar|malleshwaram|malleswaram|bannerghatta|ksca|dandeli|yadgir|channapatna|kanakapura|doddaballapur',
  'Kerala': 'tvm|keralam|vazhuthacaud|kerala|thiruvananthapuram|trivandrum|kochi|cochin|ernakulam|kozhikode|calicut|thrissur|trichur|kollam|quilon|kannur|alappuzha|alleppey|palakkad|palghat|malappuram|kottayam|kasaragod|kasargod|pathanamthitta|idukki|wayanad|thodupuzha|perinthalmanna|kothamangalam|muvattupuzha|aluva|angamaly|kayamkulam|changanassery|changanacherry|thiruvalla|tiruvalla|attingal|neyyattinkara|varkala|irinjalakuda|chalakudy|guruvayur|kunnamkulam|kodungallur|tirur|manjeri|ponnani|vadakara|vatakara|thalassery|tellicherry|payyannur|taliparamba|kanhangad|ottapalam|shoranur|mannarkkad|cherthala|kalamassery|kakkanad|paravur|parippally|paripally|paripalli|pakalkuri|adoor|punalur|karunagappally|kottarakkara|tirurkad|perumbavoor|nilambur|kattappana|koyilandy|tripunithura|edappally|haripad|mavelikara|chengannur',
  'Ladakh': 'leh ladakh|ladakh|kargil',
  'Madhya Pradesh': 'madhya pradesh|bhopal|indore|jabalpur|gwalior|ujjain|satna|rewa|ratlam|dewas|chhindwara|singrauli|katni|khandwa|burhanpur|khargone|neemuch|mandsaur|vidisha|hoshangabad|narmadapuram|itarsi|betul|balaghat|seoni|shivpuri|damoh|shahdol|sehore|morena|bhind|datia|tikamgarh|chhatarpur|sidhi|pithampur|barwani|jhabua|harda|raisen|narsinghpur|mandla|anuppur|umaria|nagda',
  'Maharashtra': 'seawoods|kalyan west|kalyan east|maharashtra|mumbai|bombay|navi mumbai|pune|poona|nagpur|thane|nashik|nasik|kolhapur|solapur|sangli|miraj|satara|karad|amravati|akola|latur|nanded|jalgaon|dhule|ahmednagar|ahilyanagar|chhatrapati sambhajinagar|sambhajinagar|chh sambhajinagar|chandrapur|wardha|yavatmal|parbhani|jalna|beed|osmanabad|dharashiv|ratnagiri|sindhudurg|raigad|panvel|kharghar|dombivli|dombivali|ulhasnagar|bhiwandi|vasai|virar|palghar|mira road|bhayandar|ichalkaranji|baramati|pimpri|chinchwad|pcmc|wakad|hinjewadi|kothrud|hadapsar|kharadi|karvenagar|karve nagar|erandwane|erandawane|khadki|kirkee|vashi|nerul|belapur|airoli|borivali|kandivali|malad|goregaon|andheri|jogeshwari|vile parle|bandra|dadar|chembur|mulund|ghatkopar|powai|bhandup|kurla|sion|matunga|dahisar|badlapur|ambernath|khopoli|alibag|alibaug|lonavala|gondia|bhandara|buldhana|buldana|washim|hingoli|nandurbar|malegaon|shirdi|bhusawal|sawantwadi|kudal|chiplun|gadhinglaj|jaysingpur|islampur|pandharpur|barshi|udgir|talegaon|chakan|gadchiroli|kankavli|shegaon|khamgaon|sangamner|phaltan',
  'Manipur': 'manipur|imphal|thoubal|bishnupur manipur|churachandpur',
  'Meghalaya': 'meghalaya|shillong|tura|jowai',
  'Mizoram': 'mizoram|aizawl|lunglei',
  'Nagaland': 'nagaland|kohima|dimapur|mokokchung',
  'Delhi': 'new delhi|delhi|dwarka|janakpuri|pitampura|karkardooma|laxmi nagar|saket|vasant kunj|mayur vihar|punjabi bagh|paschim vihar|connaught place|preet vihar|rajouri garden',
  'Odisha': 'bbsr|jagannath puri|puri odisha|odisha|orissa|bhubaneswar|bhubaneshwar|cuttack|rourkela|sambalpur|berhampur|brahmapur|balasore|baleswar|baripada|angul|jharsuguda|balangir|bolangir|bargarh|kantabanji|koraput|jeypore|rayagada|bhadrak|kendrapara|jagatsinghpur|jajpur|dhenkanal|keonjhar|kendujhar|sundargarh|phulbani|kandhamal|kalahandi|bhawanipatna|nayagarh|khordha|khurda|paradip|paradeep|ganjam|mayurbhanj|titlagarh|nuapada|malkangiri|nabarangpur|talcher',
  'Puducherry': 'puducherry|pondicherry|pondy|karaikal|yanam',
  'Punjab': 'punjab|ludhiana|amritsar|jalandhar|patiala|bathinda|bhatinda|mohali|sas nagar|pathankot|hoshiarpur|moga|batala|firozpur|ferozepur|fazilka|abohar|malerkotla|phagwara|kapurthala|sangrur|barnala|muktsar|faridkot|gurdaspur|ropar|rupnagar|fatehgarh sahib|zirakpur|kharar|rajpura|nabha|tarn taran|nawanshahr|sirhind|dera bassi|derabassi',
  'Rajasthan': 'hiran mangri|rajasthan|jaipur|jodhpur|udaipur|bikaner|ajmer|alwar|bhilwara|sikar|bharatpur|sri ganganagar|sriganganagar|ganganagar|hanumangarh|sirohi|jhunjhunu|chittorgarh|banswara|dungarpur|barmer|jaisalmer|nagaur|churu|tonk|dausa|sawai madhopur|dholpur|karauli|jhalawar|bundi|baran|rajsamand|kishangarh|beawar|abu road|mount abu|pilani|neemrana|bhiwadi|kuchaman|kota|falna|balotra',
  'Sikkim': 'sikkim|gangtok|namchi|pelling',
  'Tamil Nadu': 'harur|tamilnau|madambakkam|tamil nadu|tamilnadu|tamil nādu|chennai|madras|coimbatore|kovai|madurai|madural|tiruchirappalli|tiruchirapalli|trichirappalli|tiruchirapalli|trichy|tiruchy|salem|tirunelveli|nellai|tiruppur|tirupur|erode|vellore|thoothukudi|tuticorin|thanjavur|tanjore|dindigul|karur|namakkal|nagercoil|kanyakumari|kanniyakumari|hosur|krishnagiri|dharmapuri|kanchipuram|kancheepuram|chengalpattu|tiruvallur|thiruvallur|tiruvannamalai|thiruvannamalai|villupuram|viluppuram|cuddalore|neyveli|chidambaram|kumbakonam|mayiladuthurai|nagapattinam|tiruvarur|thiruvarur|pudukkottai|pudukottai|aranthangi|sivagangai|sivaganga|karaikudi|ramanathapuram|ramnad|virudhunagar|sivakasi|rajapalayam|srivilliputhur|aruppukottai|theni|tenkasi|tirupattur|tirupathur|ranipet|arakkonam|ambur|vaniyambadi|gudiyatham|tiruchengode|thiruchengode|mettupalayam|pollachi|udumalpet|udumalaipettai|gobichettipalayam|perundurai|kangayam|kangeyam|dharapuram|palladam|ooty|udhagamandalam|nilgiris|coonoor|perambalur|ariyalur|kallakurichi|tindivanam|tambaram|avadi|mylapore|kilpauk|ambattur|velachery|porur|poonamallee|sriperumbudur|kovilpatti|marthandam|aralvaimozhi|aralvaimoli|sankarankovil|cumbum tamil|palani|oddanchatram|attur|mettur|edappadi|rasipuram|komarapalayam|kumarapalayam|manapparai|musiri|thuraiyur|pattukkottai|pattukottai|mannargudi|paramakudi|devakottai|peruntholuvu|vennaimalai',
  'Telangana': 'telangana|hyderabad|secunderabad|warangal|hanamkonda|hanumakonda|karimnagar|nizamabad|khammam|nalgonda|mahbubnagar|mahabubnagar|siddipet|suryapet|adilabad|mancherial|ramagundam|godavarikhani|sangareddy|medak|jagtial|jagitial|kamareddy|miryalaguda|wanaparthy|gadwal|nagarkurnool|vikarabad|bhongir|bhuvanagiri|jangaon|kothagudem|bhadrachalam|sircilla|kukatpally|bachupally|nizampet|miyapur|gachibowli|madhapur|kondapur|kothapet|nagole|attapur|uppal|dilsukhnagar|lb nagar|l b nagar|malkajgiri|kompally|alwal|sundarayya|narayanaguda|himayatnagar|banjara hills|jubilee hills|kachiguda|medchal|shamirpet|pragathi nagar|puppalaguda|manikonda|tsca',
  'Tripura': 'tripura|agartala|dharmanagar|kailashahar',
  'Uttar Pradesh': 'gola gokaran nath|uttar pradesh|lucknow|kanpur|ghaziabad|noida|greater noida|agra|varanasi|banaras|meerut|prayagraj|allahabad|bareilly|aligarh|moradabad|saharanpur|gorakhpur|firozabad|jhansi|muzaffarnagar|mathura|vrindavan|rampur up|shahjahanpur|ayodhya|faizabad|etawah|mirzapur|bulandshahr|sambhal|amroha|hardoi|fatehpur|raebareli|rae bareli|orai|sitapur|bahraich|modinagar|unnao|jaunpur|lakhimpur kheri|hathras|pilibhit|barabanki|gonda|mainpuri|lalitpur|etah|deoria|ghazipur|sultanpur|azamgarh|bijnor|chandausi|ballia|hapur|kanpur nagar|indirapuram|vaishali|vasundhara ghaziabad|kakadev|kasganj|farrukhabad|kannauj|sonbhadra|bhadohi|chitrakoot|baghpat|shamli',
  'Uttarakhand': 'uttarakhand|uttrakhand|dehradun|haridwar|hardwar|roorkee|haldwani|rudrapur|kashipur|rishikesh|nainital|almora|pithoragarh|kotdwar|kotdwara|pauri|tehri|udham singh nagar|vikasnagar|mussoorie|ramnagar uk',
  'West Bengal': 'guskara|birati|dum dum|west bengal|kolkata|calcutta|howrah|hooghly|siliguri|durgapur|asansol|bardhaman|burdwan|malda|jalpaiguri|dhupguri|cooch behar|coochbehar|alipurduar|darjeeling|kalimpong|kharagpur|midnapore|medinipur|haldia|krishnanagar|krishnagar|murshidabad|berhampore|baharampur|bankura|purulia|birbhum|bolpur|santiniketan|raiganj|balurghat|dinajpur|parganas|barasat|barrackpore|kalyani|salt lake|dankuni|serampore|chandannagar|chinsurah|bangaon|basirhat|contai|tamluk|jhargram|arambagh|ranaghat|new town kolkata|rajarhat|naihati',
};

const PINS = [
  [/^11/, 'Delhi'], [/^1[23]/, 'Haryana'], [/^1[45]/, 'Punjab'], [/^17/, 'Himachal Pradesh'], [/^194/, 'Ladakh'], [/^1[89]/, 'Jammu and Kashmir'],
  [/^(248|249|263)/, 'Uttarakhand'], [/^(20|21|22|23|25|27|28)/, 'Uttar Pradesh'], [/^3[0-4]/, 'Rajasthan'], [/^3[6-9]/, 'Gujarat'],
  [/^403/, 'Goa'], [/^4[0-4]/, 'Maharashtra'], [/^4[5-8]/, 'Madhya Pradesh'], [/^49/, 'Chhattisgarh'], [/^50/, 'Telangana'], [/^5[123]/, 'Andhra Pradesh'],
  [/^5[6-9]/, 'Karnataka'], [/^605/, null], [/^6[0-4]/, 'Tamil Nadu'], [/^6[789]/, 'Kerala'], [/^737/, 'Sikkim'], [/^744/, null], [/^7[0-4]/, 'West Bengal'],
  [/^7[567]/, 'Odisha'], [/^78/, 'Assam'], [/^79[0-2]/, 'Arunachal Pradesh'], [/^79[34]/, 'Meghalaya'], [/^795/, 'Manipur'], [/^796/, 'Mizoram'],
  [/^79[78]/, 'Nagaland'], [/^799/, 'Tripura'], [/^8(0|4|5)/, 'Bihar'], [/^83/, 'Jharkhand'],
];

const norm = (s) => ` ${String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\d&]+/gu, ' ').trim()} `;
const NAMES = Object.entries(PLACES)
  .flatMap(([state, names]) => names.split('|').map((n) => ({ n: norm(n), state, isState: norm(n) === norm(state) })))
  .sort((a, b) => b.n.length - a.n.length);

// The state named last in a text: addresses run from the building to the state.
// A school chain, not a place.
const NOT_PLACES = /delhi public|delhi world public|delhi road|punjab national|gujarat bhavan|andhra bank/g;

function stateIn(text) {
  let t = norm(text).replace(NOT_PLACES, '#');
  if (t.trim() === '') return null;
  const hits = [];
  for (const { n, state, isState } of NAMES) {
    const i = t.lastIndexOf(n);
    if (i < 0) continue;
    if (isState) return state;
    hits.push([i, state]);
    t = t.replaceAll(n, ` ${'#'.repeat(n.length - 2)} `); // so "delhi" isn't found again inside "new delhi"
  }
  return hits.length ? hits.sort((a, b) => b[0] - a[0])[0][1] : null;
}

function stateByPin(text) {
  const pins = String(text || '').match(/(?<!\d)[1-8]\d{2}\s?\d{3}(?!\d)/g) || [];
  for (const p of pins) for (const [re, state] of PINS) if (re.test(p)) return state;
  return null;
}

// The venue decides; the tournament's name and organizer only when it doesn't,
// as an organizer often runs events away from home.
export function indianState(t) {
  if (t.countryCode !== 'IN') return null;
  return stateIn(t.city) || stateByPin(t.city) || stateIn(t.name) || stateIn(t.organizer);
}

// States with a page: those with a steady flow of tournaments, judged on every
// one ever listed, so a page doesn't come and go with the season.
const MIN_EVER = 8;
export const stateSlug = (state) => state.toLowerCase().replaceAll(' ', '-');
export function statesWithPages(archive) {
  const n = {};
  for (const t of archive) {
    const s = indianState(t);
    if (s) n[s] = (n[s] || 0) + 1;
  }
  return Object.keys(n).filter((s) => n[s] >= MIN_EVER).sort();
}

// The cities people search for, named in the page's title and description.
export const STATE_CITIES = {
  'Andhra Pradesh': 'Visakhapatnam, Vijayawada', Assam: 'Guwahati', Bihar: 'Patna', Chhattisgarh: 'Raipur', Gujarat: 'Ahmedabad, Surat',
  Haryana: 'Gurugram, Faridabad', Jharkhand: 'Ranchi, Jamshedpur', Karnataka: 'Bengaluru, Mysuru', Kerala: 'Kochi, Thiruvananthapuram',
  'Madhya Pradesh': 'Indore, Bhopal', Maharashtra: 'Mumbai, Pune', Odisha: 'Bhubaneswar, Cuttack', Punjab: 'Ludhiana, Mohali',
  Rajasthan: 'Jaipur, Udaipur', 'Tamil Nadu': 'Chennai, Coimbatore', Telangana: 'Hyderabad', 'Uttar Pradesh': 'Noida, Lucknow, Kanpur',
  Uttarakhand: 'Dehradun', 'West Bengal': 'Kolkata',
};

export const _test = { stateIn, stateByPin };
