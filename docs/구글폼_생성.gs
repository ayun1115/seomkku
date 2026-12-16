/**
 * 제주 여행 불편 조사 설문 – 구글폼 자동 생성 스크립트
 * 사용법: https://script.google.com 에서 새 프로젝트를 만들고 이 코드를 붙여넣은 뒤
 *         createJejuSurveyForm 함수를 실행하세요. (최초 1회 권한 승인 필요)
 * 실행 후 [보기 > 실행 로그]에 응답용 링크와 편집용 링크가 출력됩니다.
 */
function createJejuSurveyForm() {
  var form = FormApp.create('제주 여행 불편 조사');
  form.setDescription('제주에 여행 온 분들이 겪는 불편을 알아보기 위한 설문입니다. 소요 시간은 약 3분이며, 응답은 앱 기획에만 사용합니다.');
  form.setCollectEmail(false);
  form.setProgressBar(true);

  // ── 기본 정보 ──
  form.addPageBreakItem().setTitle('기본 정보');
  radio(form, 'Q1. 연령대를 선택해 주세요.',
    ['10대 이하', '20대', '30대', '40대', '50대 이상']);
  radio(form, 'Q2. 어떤 형태로 여행하고 계신가요?',
    ['내국인 – 혼자', '내국인 – 연인·부부(커플)', '내국인 – 가족(아이 동반 포함)', '내국인 – 친구·동료', '외국인 여행자']);

  // ── 여행 중 불편 ──
  form.addPageBreakItem().setTitle('여행 중 불편');
  radio(form, 'Q3. 제주에서 주로 이용한 이동수단은 무엇인가요?',
    ['렌터카', '시내·시외버스', '택시·호출택시', '전기자전거·스쿠터', '투어·셔틀버스']);

  var q4 = form.addCheckboxItem();
  q4.setTitle('Q4. 여행 중 가장 불편했던 점은 무엇인가요? (최대 2개)')
    .setChoiceValues([
      '이동·교통(배차 간격, 이동 시간)', '주차', '맛집·카페 대기', '날씨 변화로 인한 일정 차질',
      '믿을 만한 정보 부족', '언어 소통', '높은 물가·가격', '화장실·편의시설 부족'])
    .setRequired(true)
    .setValidation(FormApp.createCheckboxValidation()
      .setHelpText('최대 2개까지 선택할 수 있습니다.')
      .requireSelectAtMost(2).build());

  form.addCheckboxItem()
    .setTitle('Q5. 여행 정보는 주로 어디서 얻으셨나요? (복수 선택)')
    .setChoiceValues(['인스타그램·SNS', '블로그·카페 후기', '지도 앱 (네이버·카카오·구글 등)', '지인 추천', '여행 플랫폼·가이드북'])
    .setRequired(true);

  radio(form, 'Q6. 정보를 찾을 때 가장 불편했던 점은 무엇인가요?',
    ['광고성 후기가 많아 믿기 어렵다', '최신 정보(휴무·가격 변경)가 맞지 않는다', '정보가 여러 앱에 흩어져 있다',
     '지금 그 장소의 혼잡·대기 상황을 알 수 없다', '내 언어로 된 정보가 부족하다']);
  radio(form, 'Q7. 여행 중 계획을 바꾼 가장 큰 이유는 무엇인가요?',
    ['날씨 (비·강풍·안개)', '예상보다 긴 이동·대기 시간', '휴무·영업 종료', '체력·컨디션 저하', '계획을 바꾼 적 없다']);
  radio(form, 'Q8. 여행을 기록하는 방법은 무엇인가요?',
    ['사진·영상만 찍는다', 'SNS에 올린다', '메모·일기 앱에 쓴다', '별도로 기록하지 않는다']);
  radio(form, 'Q9. 제주 여행 앱에 가장 필요한 기능을 하나만 고른다면?',
    ['날씨에 맞춰 바꿔 주는 일정 추천', '버스·택시·렌터카를 합친 이동 안내', '실시간 혼잡·대기 정보',
     '현지인·검증된 후기 기반 장소 추천', '실시간 번역·다국어 안내', '사진으로 쉽게 남기는 여행 기록']);

  // ── 자유 의견 ──
  form.addPageBreakItem().setTitle('자유 의견');
  form.addParagraphTextItem()
    .setTitle('Q10. 제주 여행 중 겪은 가장 불편한 경험이나, 앱에 바라는 점을 자유롭게 적어 주세요.')
    .setRequired(false);

  form.setConfirmationMessage('응답해 주셔서 감사합니다!');

  Logger.log('응답용 링크(공유): ' + form.getPublishedUrl());
  Logger.log('편집용 링크: ' + form.getEditUrl());
}

function radio(form, title, choices) {
  return form.addMultipleChoiceItem()
    .setTitle(title)
    .setChoiceValues(choices)
    .setRequired(true);
}
