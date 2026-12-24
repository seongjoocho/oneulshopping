// 오늘의쇼핑 — 품목 자동 분류기
// 입력: { name, brand, siteCategory, site }  →  출력: 'padding' | 'knit' | 'longsleeve' | 'pants' | 'shoes' | 'beauty' | 'living' | 'food' | 'other'
//
// 원칙
// 1) 몰이 준 카테고리 문자열(siteCategory)이 결정적이면 그것을 먼저 신뢰한다.
// 2) 그렇지 않으면 상품명·브랜드 정규식으로 판정한다. (패딩 → 니트 → 신발 → 바지 → 뷰티 → 식품 → 리빙 → 긴팔)
// 3) 어디에도 분명히 안 맞으면 'other' — 화면 탭에는 나오지 않지만 '전체'에는 남는다.

export const CATEGORIES = [
  { id: 'all', label: '전체' },
  { id: 'padding', label: '패딩' },
  { id: 'knit', label: '니트' },
  { id: 'longsleeve', label: '긴팔' },
  { id: 'pants', label: '바지' },
  { id: 'shoes', label: '신발' },
  { id: 'beauty', label: '뷰티' },
  { id: 'living', label: '리빙' },
  { id: 'food', label: '식품' },
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.label]));

// 몰 카테고리 원문 → 품목 (결정적일 때만)
const SITE_CATEGORY_HINTS = [
  ['beauty', /뷰티|화장품|스킨케어|메이크업|향수|코스메/i],
  ['food', /식품|건강식품|푸드|음료|신선|간식|주류|정육|수산|농산|베이커리/i],
  ['shoes', /신발|슈즈|스니커즈|운동화/i],
  ['living', /주방|생활|욕실|청소|수납|인테리어|가구|가전|침구|조명|디지털|컴퓨터|음향|홈\s*데코|생필품|공구/i],
  ['padding', /패딩|다운/i],
  ['knit', /니트|가디건|스웨터/i],
  ['pants', /바지|하의|데님|팬츠/i],
];

// 상품명 정규식 — 순서가 곧 우선순위
const NAME_RULES = [
  ['padding', /(패딩|푸퍼|(?<!알)파카|무스탕|발마칸|다운\s*(재킷|자켓|점퍼|코트|파카|베스트|조끼|셔츠|스커트|원피스)|덕다운|구스다운|웰론|하이브리드\s*다운|경량\s*다운|중다운|(^|[\s\[(])다운([\s\])_.,]|$)|padding|puffer|parka|down\s*(jacket|coat|parka|vest))/i],
  ['knit', /(니트|가디건|카디건|스웨터|폴라\s*(탑|티|니트)?|터틀|풀오버|반넥|반터틀|캐시미어|울혼방|메리노|knit|sweater|cardigan|turtleneck|pullover|cashmere|merino)/i],
  ['shoes', /(신발|운동화|스니커즈|스니커|구두|로퍼|부츠|샌들|슬리퍼|펌프스|러닝화|트레이너|클로그|(^|\s)뮬(\s|$)|슬라이드|워커|보트화|축구화|농구화|스파이크|sneakers?|shoes?|boots?|loafers?|sandals?|clogs?|mules?|slippers?|trainer|pumps?|heels?)/i],
  ['pants', /(바지|팬츠|데님|청바지|슬랙스|조거|레깅스|반바지|타이즈|pants|jeans|slacks|jogger|leggings|denim|shorts|트라우저|trousers|tights)/i],
  ['beauty', /(세럼|앰플|토너|로션|스킨|에센스|마스크팩|스킨팩|시트팩|립\s*(밤|스틱|틴트|글로스|세럼)?|틴트|쿠션|파운데이션|컨실러|선\s*(크림|스틱|젤)|클렌징|샴푸|린스|컨디셔너|헤어|메이크업|아이섀도|마스카라|하이라이터|블러셔|향수|미스트|필링|각질|보습|화장품|네일|퍼프|브러시|레티놀|나이아신|히알루론|두피|바디워시|바디로션|핸드크림|치약|칫솔|가글|면도|제모|뷰티|(?<!생|아이스|커피|초코|땅콩|버터|잉글리시)크림)/i],
  ['food', /(연어|닭가슴살|떡|김치|라면|커피|간식|과자|음료|주스|밀키트|쌀|과일|딸기|감귤|블루베리|바나나|효소|영양제|단백질|샐러드|소스|반찬|볶음|찌개|만두|교자|빵|케이크|초콜릿|젤리|견과|유산균|오메가|비타민|홍삼|스낵|우유|두부|계란|달걀|유정란|잡곡|분말|즙|콜라|사이다|생수|워터|밀크|참기름|들기름|간장|고추장|된장|매실|꿀|버터|치즈|요거트|아이스크림|와인|맥주|소주|통조림|(^|\s)햄(\s|$)|소시지|베이컨|어묵|해산물|새우|조개|전복|미역|멸치|건강식품|식품|푸드|육포|젓갈|장아찌|피클|시리얼|오트밀|그래놀라|티백|녹차|홍차|보리차|인삼|흑염소|석류|글루타치온|락토|프로바이오|마그네슘|아연|엽산|올리브유|현미|백미|찹쌀|누룽지|국밥|(^|\s)국(\s|$)|(^|\s)탕(\s|$)|찜|구이|조림|무침|나물|장조림|메추리알|맛살|크래미|참치|고등어|갈치|오징어|낙지|문어|쭈꾸미|주꾸미|삼겹살|목살|불고기|갈비|스테이크|버거|피자|치킨|핫도그|떡볶이|우동|파스타|스파게티|카레|짜장|짜파게티|너구리|돈까스|돈가스|까스|만둣국|육수|다시|액젓|청국장|순대|족발|보쌈|편육|장어|추어|아귀|대구|명태|동태|북어|황태|코다리|아구찜|해장국|설렁탕|곰탕|삼계탕|영양탕|감자탕|순댓국|부대찌개|김치찌개|된장찌개|청국장찌개|동태찌개|알탕|매운탕|갈비탕|육개장|미역국|콩나물국|북엇국|떡국|만두국|시래기국|우거지국|배추국|냉국|물냉면|비빔냉면|냉면|칼국수|수제비|라볶이|로제|마라|훠궈|덮밥|비빔밥|볶음밥|김밥|주먹밥|오므라이스|돈부리|초밥|샌드위치|토스트|베이글|도넛|마카롱|쿠키|파이|타르트|푸딩|그릭요거트|아몬드|호두|땅콩|캐슈넛|피스타치오|건포도|대추|곶감|한과|약과|엿|사탕|껌|초코|젤라또|빙수|에이드|스무디|밀크티|버블티|레모네이드|식혜|수정과|전통주|막걸리|위스키|하이볼|샴페인|스파클링|탄산수|토닉|제로\s*(콜라|사이다|슈거)|제로콜라|제로사이다|짬뽕|감바스|(^|\s)윙(\s|$)|훈제\s*오리|오리\s*(슬라이스|주물럭|훈제|불고기)|닭\s*(다리살|다리|날개|목|가슴|볶음|구이|튀김|백숙)|대파|양송이|버섯|애호박|(^|\s)사과(\s|$)|맛동산|소연골|콘드로이친|글루코사민|홍화씨|칼슘|철분|코엔자임|루테인|밀크씨슬|오메가3|비타민D|아르기닌|아미노산|크레아틴|부스터|쉐이크|프로틴|닭가슴살|곤약|도라지|배\s*농축|배도라지|쌍화|십전대보|생강|계피|대추차|유자차|매실차|레몬차|자몽|오렌지|포도|복숭아|자두|키위|망고|멜론|수박|참외|파인애플|체리|석류)/i],
  ['living', /(주방|텀블러|수납|청소|세제|세정|클리너|퍼실|유연제|티슈|화장지|키친타월|물티슈|소파|테이블|의자|조명|스탠드|커튼|매트|욕실|샤워|침구|이불|베개|쿠션|담요|가전|건전지|배터리|케이블|충전기|헤드폰|이어폰|스피커|수건|타월|행거|선반|정리함|바구니|쓰레기|빨래|세탁|다리미|청소기|가습기|공기청정기|선풍기|히터|전기요|핫팩|우산|카트|도마|냄비|프라이팬|후라이팬|식기|그릇|머그|보틀|도시락|저장용기|반찬통|주전자|커피포트|인테리어|가구|디퓨저|방향제|양초|캔들|거울|화분|서랍|옷걸이|빨래건조대|매트리스|토퍼|식탁|책상|수저|젓가락|전자레인지|에어프라이어|밥솥|블렌더|믹서|(^|\s)컵(\s|$)|(^|\s)포트(\s|$)|(^|\s)시계(\s|$)|환풍기|욕조|변기|샤워기|수전|타일|벽지|장판|커버|액자|프레임|시트지|제습기|정수기|로봇청소기|전동칫솔|드라이기|고데기|면도기|체중계|온습도계|온도계|타이머|손난로|무선충전|보조배터리|케이스|필름|마우스|키보드|모니터|노트북|태블릿|스마트워치|워치|밴드|리모컨|전구|형광등|LED|고무장갑|주방장갑|거치대|홀더|디스펜서|저울|계량|밀폐|보냉|아이스팩|배수|걸레|빗자루|쓰레기봉투|비닐|호일|소독|마스크|필터|세탁망|얼룩|제거제|방수|골드바|금\s*1|은수저|주얼리|목걸이|귀걸이|반지|팔찌|시계줄|가방걸이|신발장|신발정리|수납장|선풍기|에어컨|공기청정|제습|가습|건조대|다용도|정리대|바퀴|수레|사다리|공구|드라이버|못|접착|테이프|실리콘|본드|풀\b)/i],
  ['longsleeve', /(긴팔|맨투맨|후드|후디|스웻|셔츠|블라우스|티셔츠|반팔|재킷|자켓|점퍼|코트|(^|\s)탑(\s|$)|슬리브|집업|웜웨어|내복|파자마|잠옷|홈웨어|수트|셋업|스커트|원피스|드레스|상의|의류|폴로|카라티|니트웨어|아우터|sweatshirt|hoodie|t-?shirt|(^|\s)tee(\s|$)|shirt|blouse|jacket|coat|jumper|fleece|플리스|아노락|바람막이|윈드브레이커|트렌치|블레이저|조끼|dress|sleeve|pullover)/i],
];

/** 몰 카테고리 문자열 → 품목 (없으면 null) */
export function hintFromSiteCategory(siteCategory) {
  if (!siteCategory) return null;
  for (const [id, re] of SITE_CATEGORY_HINTS) if (re.test(siteCategory)) return id;
  return null;
}

/** 상품명 정규식 판정 (없으면 null) */
export function categoryFromName(name) {
  const s = String(name || '');
  for (const [id, re] of NAME_RULES) if (re.test(s)) return id;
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
  // 몰 자체가 뷰티 전문관인 경우
  if (site === 'musinsa_beauty' || site === 'hwahae') return 'beauty';
  // 몰이 준 카테고리가 결정적이면 우선
  const hint = hintFromSiteCategory(p?.siteCategory);
  if (hint && hint !== 'living') return hint;
  const byName = categoryFromName(`${name} ${p?.brand || ''}`);
  if (byName) return byName;
  if (hint) return hint;
  return 'other';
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
