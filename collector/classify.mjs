// 오늘의쇼핑 — 품목 자동 분류기 v1.1
// 입력: { name, brand, siteCategory, site }  →  출력: 'padding' | 'outer' | 'knit' | 'longsleeve' | 'pants' | 'shoes' | 'beauty' | 'living' | 'food' | 'other'
//
// v1.1 원칙
// 1) 매칭은 **순수 상품명**으로만 한다 — `[브랜드]`·`(옵션)` 대괄호/괄호 구간과 brand 필드를 제거한 텍스트.
//    (예: `[망고매니플리즈] BELLO WOOL COAT`→'망고' 식품 오매칭, `[디자인스킨] … 소파`→'스킨' 뷰티 오매칭 차단)
// 2) 몰 카테고리(siteCategory)가 결정적인 '신발'은 이름보다 먼저 신뢰한다. (예: '나이키 코트 헤리티지 MS'는 신발)
// 3) 잡화(가방·주얼리·모자·양말·속옷·스커트·원피스·수트)는 먼저 'other'로 분리해 니트/리빙/뷰티 오염을 막는다.
// 4) 바지 → 신발 → 패딩 → 아우터 → 니트 → 식품 → 뷰티 → 리빙 → (반팔/민소매 제외) → 긴팔 → 몰 카테고리 힌트 → 몰 기본값
//    순으로 '먼저 맞는 규칙 하나'가 이긴다. (예: '패딩팬츠'→바지, '패딩 슬립온'→신발, '캐시미어 코트'→아우터, '캐시미어 팬츠'→바지)
// 5) 어디에도 안 맞으면 'other' — 탭에는 안 보이지만 '전체'에는 남는다.

export const CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'padding', label: '패딩' },
  { id: 'outer', label: '아우터' },
  { id: 'knit', label: '니트' },
  { id: 'longsleeve', label: '긴팔' },
  { id: 'pants', label: '바지' },
  { id: 'shoes', label: '신발' },
  { id: 'beauty', label: '뷰티' },
  { id: 'living', label: '리빙' },
  { id: 'food', label: '식품' },
];

export const CATEGORY_IDS = [...CATEGORIES.map((c) => c.id), 'other'];
export const CATEGORY_LABEL = { ...Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label])), other: '기타' };

/* ───────────── 이름 정리 ───────────── */

export function cleanName(name) {
  // [대괄호]·(괄호) 구간 제거 — 브랜드·기획 문구·옵션 설명은 품목 판정에서 뺀다
  return String(name || '')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 순수 상품명: 대괄호/괄호 제거 + 브랜드 문자열 제거 */
export function pureName(name, brand) {
  let t = cleanName(name);
  const b = String(brand || '').trim();
  if (b) {
    const re = new RegExp(escapeRe(b).replace(/\\?\s+/g, '\\s*'), 'gi');
    t = t.replace(re, ' ');
  }
  return t.replace(/\s+/g, ' ').trim();
}

/* ───────────── 규칙 ───────────── */

// ① 결정적 몰 카테고리 — 신발 (예: ABC마트 전 상품, 나이키 '신발')
const SHOE_SITE_CAT = /신발|슈즈|스니커즈|스포츠슈즈/;

// ② 잡화 — 옷·니트·뷰티·리빙으로 새지 않게 'other'로 먼저 분리
const GUARD_OTHER = [
  // 스커트 · 원피스 · 드레스 · 수트 · 뷔스티에  (패딩원피스는 패딩으로)
  /스커트|치마(?!살)|(?<!패딩)원피스|드레스|(?<![a-z])(dress|dresses|skirt|skirts)(?![a-z])|뷔스티에|(?<![a-z])bustier(?![a-z])|(?<![a-z])sk\s*\+/i,
  /(^|\s)수트(\s|$)/,
  // 가방 · 지갑 · 파우치  (철가방요리사=짬뽕 브랜드 제외)
  /가방(?!요리사)|백팩|숄더백|토트백|크로스백|에타백|사첼|포켓터블\s*백|(?<![a-z])(bag|bags|backpack|tote|satchel|pouch|clutch|wallet|baguette)(?![a-z])|파우치|지갑|(^|[\s\-_/])백(?=[\s\-_/]|$)/i,
  // 주얼리 (리빙에서 분리 → 기타)  ※ 반지 괄사(뷰티 도구) 제외
  /주얼리|목걸이|귀걸이|반지(?!\s*괄사)|팔찌|브레이슬릿|(?:^|\s)이어링(?!\S)|(?<![a-z])(earrings?|necklace|necklaces|bracelet|bracelets|ring)(?![a-z])|골드바|순금|금거래소|(?<![0-9a-z])(?:14|18|24)k(?![a-z0-9])|실버\s*925|silver\s*925/i,
  // 모자 · 머플러 · 장갑 · 양말 · 벨트  (바라클라바 후디드 집업=아우터, 스카프 세트 카디건/스카프 니트=니트)
  /비니|볼캡|(?<![a-z])ball\s*cap(?![a-z])|바라클라바(?!.*(?:후디드|후디|재킷|자켓|집업|패딩|플리스))|(?<![a-z])beanie(?![a-z])|모자(?!\s*관리)|대드\s*햇|양말|삭스|(?<![a-z])socks(?![a-z])|스타킹|머플러(?![\s\S]*(?:코트|자켓|재킷|점퍼|coat|jacket|카디건|가디건|니트|knit))|목도리|스카프(?!\s*(?:세트\s*)?(?:카디건|가디건|니트|knit))|(?<![a-z])muffler(?![a-z])(?![\s\S]*(?:coat|jacket))|(?<![a-z])scarf(?![a-z])|넥워머|암워머|풋워머|레그워머|(?<!고무|주방|목욕)장갑|(?<![a-z])gloves?(?![a-z])/i,
  // 속옷
  /언더웨어|이너웨어|속옷|팬티|드로즈|트렁크|브라탑|브래지어|노와이어|캡내장|브라\s*(세트|&)/i,
  // 잠옷·파자마·슬립웨어 (긴팔 아님 → 기타)
  /잠옷|파자마|(?<![a-z])pajamas?(?![a-z])|슬립\s*웨어/i,
  // 음향기기·시계 (리빙 아님 → 기타)
  /헤드폰|이어폰|손목\s*시계|(^|[\s\-_/])시계(?=$|[\s\-_/])|워치|(?<![a-z])bose(?![a-z])/i,
  // 잡화 소품
  /도어벨|오너먼트|키링|머리띠|헤어밴드|선글라스|안경/i,
];

// ③ 향수 — EDP/EDT·퍼퓸은 비니 증정 등에 묻히지 않게 뷰티 (방향제·탈취제 제외)
const PERFUME_RE = /(?<![a-z])(?:edp|edt|parfum)(?![a-z])|오드\s*퍼퓸|퍼퓸|\bdiffuser\b/i;
const PERFUME_NOT_RE = /방향제|탈취|디퓨저/i;

// ④ 바지 (부츠컷은 신발 '부츠'보다 먼저! 데님+니트 조합은 니트로)
const PANTS_RE = /바지(?!락)|팬츠|데님(?![\s\S]*(?:니트|가디건|카디건|스웨터|풀오버|knit))|청바지|슬랙스|조거|레깅스|타이즈|타이츠|트라우저|(?<![a-z])(pants|jeans?|slacks|joggers?|leggings|denim|shorts|trousers|tights|capri)(?![a-z])|부츠컷|(?:플레어|스트레이트|와이드|스키니|슬림|커브드|부츠컷)\s*진/i;

// 05 신발 — '부츠컷' 제외, '패딩 슬립온/방한화' 포함
const SHOES_RE = /신발|운동화|스니커즈|스니커|슈즈|구두|로퍼|부츠(?!\s*컷)|샌들|슬리퍼|펌프스|러닝화|트레이너|클로그|(^|\s)뮬(\s|$)|슬라이드(?!\s*실리콘)|워커|보트화|축구화|농구화|스파이크|슬립\s*온|방한화|메리\s*제인|플랫\s*슈즈|(?<![a-z])(sneakers?|shoes?|boots?|loafers?|sandals?|clogs?|mules?|slippers?|trainers?|pumps?|heels?|flats?)(?![a-z])|에어\s*맥스|에어\s*포스|조던|코르테즈|덩크|와플\s*레이서|보메로|P-?6000|V5\s*RNR|마인드\s*001|리액트\s*X|이니시에이터|플렉스\s*(러너|어드밴스)|문\s*슈|프리게임\s*뮬|카우하이드\s*더비/i;

// 06 패딩 — 구스·덕·다운·푸퍼·패딩·퀼팅 (무스탕·발마칸·시어링은 아우터 / 알파카의 '파카'·치즈다운 제외)
const PADDING_RE = /패딩|푸퍼|(?<![a-z])puffer(?![a-z])|구스|goose\s*down|덕\s*다운|(?<!치즈)다운|웰론|퀼팅|퀼티드|(?<![a-z])(quilted|quilting|padded|padding)(?![a-z])|패디드|(?<!알)파카|(?<![a-z])parka(?![a-z])|프리마로프트|primaloft|인슐레이티드|토륨|(?<![a-z])thorium(?![a-z])|세륨|(?<![a-z])cerium(?![a-z])/i;

// 07 아우터 — 코트·자켓·점퍼·무스탕·시어링·플리스·블루종·트렌치·베스트
const OUTER_RE = /코트|자켓|재킷|점퍼|무스탕|(?<![a-z])mustang(?![a-z])|시어링|(?<![a-z])shearling(?![a-z])|플리스|후리스|(?<![a-z])fleece(?![a-z])|블루종|블루존|트렌치|(?<![a-z])trench(?![a-z])|블레이저|(?<![a-z])blazer(?![a-z])|야상|발마칸|아우터|양털|(?<![a-z])half[\s-]*fur(?![a-z])|(?<![a-z])(jackets?|coats?|jumpers?|bombers?|blouson|anorak|vests?)(?![a-z])|(?<![a-z])jk(?![a-z])|(^|\s)베스트(\s|$)|조끼|윈드브레이커|바람막이|아노락|후드\s*집업|후디\s*집업|(?:후드|후디)드?\s*(?:스웨트\s*)?집업|(?<![a-z])hoodie\s*zip[-\s]*up(?![a-z])|(?<![a-z])zip[-\s]*up\s*hoodie(?![a-z])|(?:퍼|fur).{0,14}(?:후드|집업|zip-?up)|(?:후드|집업|zip-?up).{0,14}(?:퍼|fur)/i;

// 08 니트 — 캐시미어·울혼방은 코트/팬츠/머플러/장갑(위에서 먼저 걸러짐)이 아닐 때만
const KNIT_RE = /니트|가디건|카디건|스웨터|폴라(?!\s*플리스)|터틀\s*넥|터틀넥|터틀|(?<![a-z])turtleneck(?![a-z])|풀오버|(?<![a-z])(pullover|cardigan|sweater|knit|knitwear|merino|cashmere|angora|mohair)(?![a-z])|반넥|하프넥|모크넥|메리노|캐시미어|울혼방|알파카|앙고라|모헤어|케이블|자카드|울캐시/i;

// 09 식품 (+ 보충제: 프로틴·BCAA·크레아틴 등은 뷰티가 아니라 식품)
const FOOD_RE = /연어|닭가슴살|(^|\s)닭(\s|$)|떡|김치|라면|커피|간식|과자|음료|주스|밀키트|쌀|과일|딸기|감귤|블루베리|바나나|효소|영양제|단백질|샐러드|소스|반찬|볶음|찌개|만두|교자|빵|케이크|초콜릿|젤리|견과|유산균|오메가|비타민|홍삼|스낵|우유|두부|계란|달걀|유정란|잡곡|분말|즙|콜라|사이다|생수|워터|밀크(?!소다)|참기름|들기름|간장|고추장|된장|매실|꿀|버터|치즈|요거트|아이스크림|와인|맥주|소주|통조림|(^|\s)햄(\s|$)|소시지|소세지|베이컨|어묵|해산물|새우|조개|전복|미역|멸치|건강식품|식품|푸드|육포|젓갈|장아찌|피클|시리얼|오트밀|그래놀라|티백|녹차|홍차|보리차|인삼|흑염소|석류|글루타치온|락토|프로바이오|마그네슘|아연|엽산|올리브유|현미|백미|찹쌀|누룽지|국밥|(^|\s)국(\s|$)|(^|\s)탕(\s|$)|찜|구이|조림|무침|나물|장조림|메추리알|맛살|크래미|참치|고등어|갈치|오징어|낙지|문어|쭈꾸미|주꾸미|삼겹살|목살|불고기|갈비|스테이크|버거|피자|치킨|핫도그|떡볶이|우동|파스타|스파게티|카레|짜장|짜파게티|너구리|돈까스|돈가스|까스|만둣국|육수|다시|액젓|청국장|순대|족발|보쌈|편육|장어|추어|아귀|대구|명태|동태|북어|황태|코다리|아구찜|해장국|설렁탕|곰탕|삼계탕|영양탕|감자탕|순댓국|부대찌개|김치찌개|된장찌개|동태찌개|알탕|매운탕|갈비탕|육개장|미역국|콩나물국|북엇국|떡국|만두국|시래기국|우거지국|배추국|냉국|물냉면|비빔냉면|냉면|칼국수|수제비|라볶이|로제|마라|훠궈|덮밥|비빔밥|볶음밥|김밥|주먹밥|오므라이스|돈부리|초밥|샌드위치|토스트|베이글|도넛|마카롱|쿠키|파이|타르트|푸딩|그릭요거트|아몬드|호두|땅콩|캐슈넛|피스타치오|건포도|대추|곶감|한과|약과|엿|사탕|껌|초코|젤라또|빙수|에이드|스무디|밀크티|버블티|레모네이드|식혜|수정과|전통주|막걸리|위스키|하이볼|샴페인|스파클링|탄산수|토닉|제로\s*(콜라|사이다|슈거)|제로콜라|제로사이다|짬뽕|감바스|(^|\s)윙(\s|$)|훈제\s*오리|오리\s*(슬라이스|주물럭|훈제|불고기)|닭\s*(다리살|다리|날개|목|가슴|볶음|구이|튀김|백숙)|대파|양송이|버섯|애호박|사과|맛동산|소연골|콘드로이친|글루코사민|홍화씨|칼슘|철분|코엔자임|루테인|밀크씨슬|오메가3|비타민D|아르기닌|아미노산|크레아틴|쉐이크|프로틴|bcaa|고단백|더단백|곤약|도라지|배\s*농축|배도라지|쌍화|십전대보|생강|계피|대추차|유자차|매실차|레몬차|자몽|오렌지|(?<!바다)포도|복숭아|자두|키위|망고|멜론|수박|참외|파인애플|체리|폭립|호빵|삼립|양갱|강정|드립백|샤브샤브|숙주|고추|삼다수|란\s*\d+\s*구|(^|\s)무(\s|$)|양상추|상추|진미채|건어물|수향미|햅쌀|채소/i;

// 09-b 보충제 — 뷰티 전문관(무신사 뷰티·화해)에 들어와도 식품으로 보낸다
const SUPPLEMENT_RE = /bcaa|크레아틴|프로틴|아미노산|고단백|더단백|쉐이크|글루타치온|비타민|오메가|유산균|프로바이오|마그네슘|아연|엽산|칼슘|철분|루테인|밀크씨슬|콘드로이친|소연골|글루코사민|홍삼|영양제|효소/i;

// 10 뷰티 — '립'은 단어 단위 키워드만(삼립호빵 차단), 크림은 음식 크림 제외
const BEAUTY_RE = /세럼|앰플|토너|로션|스킨|에센스|마스크팩|스킨팩|시트\s*마스크|시트팩|(?<![a-z])(serum|toner|ampoule|essence)(?![a-z])|립\s*스틱|립\s*밤|립\s*글로스|립\s*틴트|립\s*라이너|립\s*오일|립\s*플럼퍼|립\s*펜슬|립\s*세린|립\s*슬리핑|립\s*마스크|립\s*케어|립밤|립스틱|립글로스|립틴트|립라이너|립오일|립플럼퍼|립세린|립케어|(?<![a-z])lip\s*(?:stick|balm|gloss|tint|oil|liner|mask|care)(?![a-z])|틴트|틴티드|쿠션|파운데이션|컨실러|선\s*(?:크림|스틱|젤|스크린)|클렌징|샴푸|린스|컨디셔너|헤어(?!리)|메이크업|아이\s*섀도|섀도우|쉐도우|마스카라|하이라이터|하이라이팅|블러셔|블러쉬|향수|미스트(?!\s*유리)|필링|각질|보습|화장품|네일|브러시|브러쉬|레티놀|나이아신|히알루론|두피|바디\s*워시|바디\s*로션|바디\s*크림|바디\s*미스트|핸드\s*크림|치약|칫솔|가글|면도|제모|뷰티|괄사|입욕제|롱웨어|아이라이너|(?<!생|아이스|커피|초코|땅콩|버터|잉글리시|치즈|사워|휘핑|슈)크림(?!\s*(?:짬뽕|파스타|스프|소스|카레|빵|라떼|우동|치킨))/i;

// 11 리빙 — 주얼리·골드바·헤드폰·시계는 제외(기타로) · 커버낫/마스크팩/미스트 유리접시 오매칭 차단
const LIVING_RE = /주방|텀블러|수납|청소|세제|세정|클리너|퍼실|유연제|티슈|화장지|키친타월|물티슈|비데|\d+겹|\d+롤|소파|테이블|의자|조명|스탠드|커튼|매트(?!리스)|욕실|샤워|침구|이불|베개|쿠션|담요|가전|건전지|배터리|케이블|충전기|스피커|수건|타월|행거|선반|정리함|바구니|쓰레기|빨래|세탁|다리미|청소기|가습기|공기청정기|선풍기|히터|전기요|핫팩|우산|카트|도마|냄비|프라이팬|후라이팬|식기|그릇|머그|보틀|도시락|저장용기|반찬통|주전자|커피포트|인테리어|가구|디퓨저|방향제|양초|캔들|거울|화분|서랍|옷걸이|빨래건조대|매트리스|토퍼|식탁|책상|수저|젓가락|전자레인지|에어프라이어|밥솥|블렌더|믹서|(^|\s)컵(\s|$)|(^|\s)포트(\s|$)|환풍기|욕조|변기|샤워기|수전|타일|벽지|장판|액자|프레임|시트지|제습기|정수기|로봇청소기|전동칫솔|드라이기|고데기|면도기|체중계|온습도계|온도계|타이머|손난로|무선충전|보조배터리|케이스|필름|마우스|키보드|모니터|노트북|태블릿|리모컨|전구|형광등|(?<![a-z])led(?![a-z])|고무장갑|주방장갑|거치대|홀더|디스펜서|저울|계량|밀폐|보냉|아이스팩|배수|걸레|빗자루|쓰레기봉투|비닐|호일|소독|마스크(?!\s*팩)|필터|세탁망|얼룩|제거제|방수|공구|드라이버|접착|테이프|실리콘|본드|지퍼백|접시|플레이트|(?<![a-z])plate(?![a-z])|유리병|침대|관리기|탈취제|새니타이저|손소독|스팀다리미|커버(?!낫)|스노우볼/i;

// 12 반팔·민소매 — 긴팔 탭에서 제외 (니트/아우터가 먼저면 그쪽 유지: '쇼트 슬리브 가디건'→니트)
const NOT_LONGSLEEVE = /반팔|숏\s*슬리브|(?<![a-z])short\s*sleeve(?![a-z])|민소매|슬리브리스|(?<![a-z])sleeveless(?![a-z])|탱크\s*탑|(?<![a-z])tank\s*top(?![a-z])/i;

// 13 긴팔 — 맨투맨·후드·셔츠·블라우스·티셔츠·홈웨어·웜웨어 (잠옷·파자마·후드집업은 위에서 이미 분리)
const LONGSLEEVE_RE = /긴\s*팔|맨투맨|후드|후디|스웻|셔츠|블라우스|티셔츠|(?<![a-z])(?:t-?shirts?|tees?|shirts?|blouses?|sweatshirts?|hoodies?|long\s*sleeves?|longsleeve)(?![a-z])|롱\s*슬리브|롱슬리브|슬리브|웜웨어|내복|내의|홈웨어|상의|의류|폴로|카라티|(?<![a-z])polo(?![a-z])|(?<![a-z])top(?![a-z])|(^|\s)탑(\s|$)/i;

// 14 몰 카테고리 힌트 (이름 규칙이 아무것도 못 잡았을 때만)
const SITE_CATEGORY_RULES = [
  ['shoes', /신발|슈즈|스니커즈|스포츠슈즈/],
  ['beauty', /뷰티|화장품|스킨케어|메이크업|향수|코스메|크림|에센스|세럼|앰플|스킨\/토너|립메이크업|미스트\/픽서|샴푸|미용/],
  ['food', /식품|건강식품|푸드|음료|신선|간식|주류|정육|수산|농산|베이커리/],
  ['living', /주방|생활|욕실|청소|수납|인테리어|가구|가전|침구|조명|디지털|컴퓨터|음향|홈\s*데코|생필품|공구/],
  ['other', /스커트|원피스|수트|언더웨어|주얼리|가방|모자|액세서리|스테이셔너리|키즈|베이비|레저|스포츠\s|스포츠잡화|장비|용품/],
  ['padding', /패딩|다운/],
  ['outer', /코트|자켓|재킷|점퍼|아우터|아웃도어\s*상의/],
  ['knit', /니트|가디건|스웨터/],
  ['pants', /바지|하의|데님|팬츠/],
  ['longsleeve', /상의|의류|홈웨어|잠옷|아웃도어|스포츠웨어/],
];

// 15 브랜드 힌트 — 이름만으로 못 가릴 때 브랜드로 확정
const BRAND_SHOE_RE = /^(어그|ugg|살로몬|salomon|미즈노|mizuno|캠퍼|camper|크록스|crocs|닥터마틴|dr\.?\s*martens|아식스|asics|휠라|fila|스케쳐스|skechers|푸마|puma)$/i;
const BRAND_NB_CODE_RE = /^(?:NB[A-Z]{2,}\d*|[A-Z]{1,2}\d{3,4}[A-Z0-9]{2,}|\d{3,4}\s*V\d+)/i; // 뉴발란스 모델 코드 (W480SK5 · MT410GC5 · ML2002R0 · U74096I …)
const BRAND_FOOD_RE = /(식품|우유|농산|축산|수산|정육|푸드|오리|목장|농장|청과|과일|베이커리|제과|식당|반찬|김치)/;
const BRAND_LIVING_RE = /(침대|가구|생활|홈)/;

// 16 몰 기본값 — 컬리=식품, 무신사 뷰티·화해=뷰티(보충제 제외)
const DEFAULT_FOOD_SITES = new Set(['kurly']);
const DEFAULT_BEAUTY_SITES = new Set(['musinsa_beauty', 'hwahae']);

/* ───────────── 판정 함수 ───────────── */

/** 몰 카테고리 문자열 → 품목 (결정적일 때만) */
export function hintFromSiteCategory(siteCategory) {
  if (!siteCategory) return null;
  for (const [id, re] of SITE_CATEGORY_RULES) if (re.test(siteCategory)) return id;
  return null;
}

/** 상품명 정규식 판정 (없으면 null) — 순수 상품명(브랜드·대괄호 제거) 기준 */
export function categoryFromName(name, brand = '') {
  const s = pureName(name, brand);
  if (!s) return null;
  if (PERFUME_RE.test(s) && !PERFUME_NOT_RE.test(s)) return 'beauty';
  if (/스킨팩|마스크\s*팩|시트\s*마스크|시트팩/.test(s)) return 'beauty';
  for (const re of GUARD_OTHER) if (re.test(s)) return 'other';
  if (PANTS_RE.test(s)) return 'pants';
  if (SHOES_RE.test(s)) return 'shoes';
  if (PADDING_RE.test(s)) {
    // '패딩코트'·'구스 하프코트'·'퀼팅코트'·'야상 코트' 등 '코트'가 붙은 다운·패딩은 아우터
    // (점퍼·자켓·숏패딩·롱패딩·푸퍼·토륨 후디는 패딩 유지)
    if (/코트/.test(s) && !/점퍼|자켓|재킷|숏\s*패딩|롱\s*패딩|푸퍼|토륨|후디/.test(s)) return 'outer';
    return 'padding';
  }
  if (OUTER_RE.test(s)) return 'outer';
  if (KNIT_RE.test(s)) return 'knit';
  if (FOOD_RE.test(s)) return 'food';
  if (BEAUTY_RE.test(s)) return 'beauty';
  if (LIVING_RE.test(s)) return 'living';
  if (NOT_LONGSLEEVE.test(s)) return 'other';
  if (LONGSLEEVE_RE.test(s)) return 'longsleeve';
  return null;
}

/**
 * 상품 하나를 품목으로 분류한다.
 * @param {{name?:string, brand?:string, siteCategory?:string, site?:string}} p
 * @returns {string} CATEGORY_IDS 중 하나 ('other' 포함)
 */
export function classify(p) {
  const site = p?.site || '';
  const name = String(p?.name || '');
  const brand = String(p?.brand || '');
  const siteCategory = p?.siteCategory || '';
  const pure = pureName(name, brand);

  // ① 몰이 '신발'이라고 확정한 상품은 이름보다 먼저 신뢰 (예: 나이키 코트 헤리티지 = 신발)
  if (siteCategory && SHOE_SITE_CAT.test(siteCategory)) return 'shoes';

  // ② 뷰티 전문관: 보충제만 식품으로 빼고 뷰티
  if (DEFAULT_BEAUTY_SITES.has(site)) {
    if (SUPPLEMENT_RE.test(pure) && !BEAUTY_RE.test(pure)) return 'food';
    return 'beauty';
  }

  // ③ 이름 규칙 (순수 상품명)
  const byName = categoryFromName(name, brand);
  if (byName) return byName;

  // ④ 브랜드 힌트
  if (brand) {
    const bk = brandKey(brand);
    if (BRAND_SHOE_RE.test(bk)) return 'shoes';
    if (/^(뉴발란스|newbalance|new\s*balance)$/i.test(bk) && BRAND_NB_CODE_RE.test(pure)) return 'shoes';
    if (BRAND_FOOD_RE.test(bk)) return 'food';
    if (BRAND_LIVING_RE.test(bk)) return 'living';
  }

  // ⑤ 몰 카테고리 힌트
  const hint = hintFromSiteCategory(siteCategory);
  if (hint) return hint;

  // ⑥ 몰 기본값
  if (DEFAULT_FOOD_SITES.has(site)) return 'food';
  return 'other';
}

function brandKey(b) {
  return String(b || '').toLowerCase().replace(/\s+/g, '').trim();
}

/** 품목별 건수 → 탭에 보여 줄 카테고리 목록 (0건 카테고리는 자동 숨김, 전체는 항상 맨 앞) */
export function visibleCategories(products) {
  const counts = Object.fromEntries(CATEGORY_IDS.map((id) => [id, 0]));
  counts.all = 0;
  for (const p of products) {
    counts.all += 1;
    if (p.category && counts[p.category] !== undefined) counts[p.category] += 1;
  }
  return CATEGORIES.filter((c) => c.id === 'all' || counts[c.id] > 0).map((c) => ({ ...c, count: counts[c.id] }));
}
