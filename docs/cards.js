// 성경책 카드 — 책 한 권을 끝까지 읽으면 그 책의 인물 카드가 생깁니다.
//   #/g/cards 카드첩. 받은 카드는 읽은 장 기록(일독표 + 성경일독)에서 그때그때 셉니다. 따로 저장하는 것은 「이미 뒤집어 본 카드」뿐입니다.
// 그림은 game-art.js 의 캐릭터에 수염 · 머릿수건 · 배경 · 물건을 더해 그립니다.

/** 묶음: [이름, 첫 책, 끝 책, 카드 테두리, 옅은 바탕] */
const CARD_SETS = [
  ['모세오경', 1, 5, '#7f9a3a', '#e6efc4'],
  ['역사서', 6, 17, '#d3a127', '#fbeab0'],
  ['시와 지혜', 18, 22, '#e58ea1', '#ffe1e7'],
  ['큰 선지서', 23, 27, '#b8694a', '#f9ddcc'],
  ['작은 선지서', 28, 39, '#a98238', '#f3e4bd'],
  ['복음서와 행전', 40, 44, '#4f7a2a', '#dcebbd'],
  ['바울의 편지', 45, 57, '#b0677f', '#f8dde4'],
  ['편지와 계시록', 58, 66, '#8a7a2c', '#efe8b8'],
];
const setOf = (b) => CARD_SETS.find((s) => b >= s[1] && b <= s[2]);

/** 책: { n 이름, a 별명, d 소개, v 기억할 말씀 [자리, 우리말로 풀어 쓴 뜻], look 차림, s 배경, p 물건 } */
const CARDS = {
  1: { n: '아브라함', a: '별을 세던 믿음의 조상', d: '일흔다섯 살에 하나님 말씀만 듣고 고향을 떠났어요. 아이가 없던 그에게 하나님은 밤하늘의 별을 보여 주셨습니다.', v: ['창세기 15:6', '하나님은 그의 믿음을 의로 여기셨어요.'], look: { robe: 'robe_brown', head: 'veil', veil: '#f3e3bd', handR: 'staff', beard: '#d9d4c8' }, s: 'night' },
  2: { n: '모세', a: '바다 앞에 선 지도자', d: '갈대 상자에서 건짐받은 아이가 백성을 건지는 사람이 되었어요. 말이 느리다고 사양했지만 하나님이 함께 가 주셨습니다.', v: ['출애굽기 14:13', '두려워 말고 서서 하나님이 구원하시는 것을 보라고 했어요.'], look: { robe: 'robe_red', hair: 'hair_wave', hairColor: 'gray', handR: 'staff', beard: '#a7aab3', beardLong: 1 }, s: 'sea', p: 'tablets' },
  3: { n: '아론', a: '첫 대제사장', d: '모세의 형이에요. 열두 지파의 이름이 새겨진 보석을 가슴에 달고, 백성을 대신해 하나님 앞에 나아갔어요.', v: ['레위기 19:2', '거룩하신 하나님처럼 거룩하게 살라고 하셨어요.'], look: { robe: 'robe_royal', chest: 'breastplate', head: 'turban', beard: '#8a7a6a' }, s: 'tent', p: 'censer' },
  4: { n: '갈렙', a: '여든다섯에도 산을 달라던 사람', d: '열두 정탐꾼 가운데 여호수아와 함께 「갈 수 있다」고 말했어요. 큰 포도송이를 메고 온 땅을 끝까지 믿었습니다.', v: ['민수기 14:24', '하나님은 그가 온전히 따랐다고 하셨어요.'], look: { robe: 'robe_green', hair: 'hair_curly', hairColor: 'brown', beard: '#5a3a26' }, s: 'desert', p: 'grapes' },
  5: { n: '광야에서 자란 아이', a: '말씀을 듣고 배우는 세대', d: '애굽을 본 적 없는 새 세대예요. 집에 앉았을 때나 길을 갈 때나 부모에게서 하나님 이야기를 들으며 자랐어요.', v: ['신명기 6:6-7', '이 말씀을 마음에 새기고 자녀에게 가르치라고 하셨어요.'], look: { robe: 'robe_linen', hair: 'hair_spiky', hairColor: 'brown', handR: 'scroll', child: 1, mood: 'cheer' }, s: 'tent' },
  6: { n: '여호수아', a: '강하고 담대한 새 지도자', d: '모세 곁에서 사십 년을 배운 뒤 백성을 이끌고 요단강을 건넜어요. 여리고 성을 이레 동안 돌고 나팔을 불었습니다.', v: ['여호수아 1:9', '어디로 가든지 함께하시니 담대하라고 하셨어요.'], look: { robe: 'robe_brown', chest: 'chest_silver', belt: 'belt_silver', handR: 'sword_silver', beard: '#3a2c26' }, s: 'walls', p: 'horn' },
  7: { n: '드보라', a: '종려나무 아래의 사사', d: '사람들이 찾아와 재판을 받던 선지자예요. 망설이던 장군 바락을 일으켜 세우고, 이긴 뒤에는 하나님께 노래했어요.', v: ['사사기 5:31', '주를 사랑하는 사람은 힘차게 돋는 해 같기를 노래했어요.'], look: { robe: 'robe_purple', hair: 'hair_wave', hairColor: 'black', head: 'veil', veil: '#f6d673' }, s: 'palm' },
  8: { n: '룻', a: '이삭을 줍던 모압 여인', d: '남편을 잃고도 시어머니 나오미를 떠나지 않았어요. 보리밭에서 만난 보아스와 가정을 이루어 다윗의 증조할머니가 됩니다.', v: ['룻기 1:16', '어머니의 하나님이 나의 하나님이 되신다고 고백했어요.'], look: { robe: 'robe_pink', hair: 'hair_long', hairColor: 'brown', head: 'veil', veil: '#fff1f6' }, s: 'field', p: 'barley' },
  9: { n: '사무엘', a: '밤에 부르심을 들은 아이', d: '어머니 한나의 기도로 태어나 성전에서 자랐어요. 자기를 부르시는 소리에 「말씀하옵소서」라고 대답한 아이입니다.', v: ['사무엘상 3:10', '주의 종이 듣고 있다고 대답했어요.'], look: { robe: 'robe_linen', hair: 'hair_short', hairColor: 'black', handL: 'lamp', child: 1 }, s: 'room' },
  10: { n: '다윗 왕', a: '언약궤 앞에서 춤춘 왕', d: '쫓기던 목동이 온 이스라엘의 왕이 되었어요. 큰 죄를 짓기도 했지만 숨기지 않고 엎드려 돌아왔습니다.', v: ['사무엘하 7:16', '그의 집과 나라가 영원히 이어지리라 약속하셨어요.'], look: { robe: 'robe_gold', head: 'crown_ruby', hair: 'hair_wave', hairColor: 'auburn', handR: 'scepter', beard: '#8a4227', mood: 'cheer' }, s: 'zion' },
  11: { n: '엘리야', a: '갈멜산에 선 불의 선지자', d: '사백오십 명 앞에 혼자 서서 기도했고 하늘에서 불이 내렸어요. 지쳐 쓰러졌을 때는 작은 소리로 다시 일으켜 주셨습니다.', v: ['열왕기상 19:12', '불이 지나간 뒤 세미한 소리로 말씀하셨어요.'], look: { robe: 'robe_kitty_plain', hair: 'hair_wave', hairColor: 'black', beard: '#3a2c26', beardLong: 1, handR: 'staff' }, s: 'mountain', p: 'fire' },
  12: { n: '엘리사', a: '겉옷을 이어받은 제자', d: '스승 엘리야가 하늘로 올라갈 때 끝까지 곁을 지켰어요. 과부의 기름병을 채우고 나아만의 병을 고친 다정한 선지자예요.', v: ['열왕기하 6:16', '우리와 함께한 이가 그들보다 많다고 했어요.'], look: { robe: 'robe_green', hair: 'hair_bald', beard: '#6b4428', handR: 'staff' }, s: 'river', p: 'jars' },
  13: { n: '아삽', a: '제금을 울리던 찬양 인도자', d: '다윗이 언약궤 앞에 세운 노래하는 사람이에요. 그의 자손은 포로에서 돌아온 뒤에도 성전에서 노래했습니다.', v: ['역대상 16:34', '선하시고 인자하심이 영원하신 하나님께 감사하라고 노래했어요.'], look: { robe: 'robe_pearl', head: 'turban', beard: '#5a3a26', mood: 'cheer' }, s: 'zion', p: 'cymbals' },
  14: { n: '요시야', a: '말씀을 듣고 옷을 찢은 왕', d: '여덟 살에 왕이 되어 우상을 치우고 성전을 고쳤어요. 잃어버렸던 율법책을 듣고 온 백성과 함께 하나님께 돌아왔습니다.', v: ['역대하 34:27', '하나님은 그의 부드럽고 낮은 마음을 보셨어요.'], look: { robe: 'robe_royal', head: 'crown_ruby', hair: 'hair_side', hairColor: 'brown', handR: 'scroll' }, s: 'temple' },
  15: { n: '에스라', a: '말씀을 연구하고 가르친 학사', d: '바벨론에서 넉 달을 걸어 예루살렘에 왔어요. 말씀을 먼저 배우고, 그대로 살고, 그다음에 가르치기로 마음먹은 사람입니다.', v: ['에스라 7:10', '연구하고 지키고 가르치기로 결심했어요.'], look: { robe: 'robe_linen', head: 'turban', beard: '#a7aab3', beardLong: 1, handR: 'scroll' }, s: 'road' },
  16: { n: '느헤미야', a: '쉰이틀 만에 성벽을 쌓은 총독', d: '왕의 술 관원이던 그는 무너진 고향 소식에 울며 기도했어요. 한 손에는 연장을, 한 손에는 무기를 들고 성벽을 쌓았습니다.', v: ['느헤미야 8:10', '하나님을 기뻐하는 것이 힘이라고 했어요.'], look: { robe: 'robe_red', hair: 'hair_short', hairColor: 'black', beard: '#3a2c26', belt: 'belt_bronze' }, s: 'walls', p: 'trowel' },
  17: { n: '에스더', a: '이때를 위해 왕후가 된 사람', d: '부모를 잃고 사촌 모르드개 손에 자란 소녀가 바사의 왕후가 되었어요. 죽을 각오로 왕 앞에 나아가 민족을 살렸습니다.', v: ['에스더 4:14', '왕후가 된 것이 이때를 위함이 아니냐는 말을 들었어요.'], look: { robe: 'robe_purple', head: 'tiara_pearl', hair: 'hair_princess', hairColor: 'black', chest: 'neck_pearl' }, s: 'palace' },
  18: { n: '욥', a: '폭풍 속에서 하나님을 만난 사람', d: '까닭을 모른 채 모든 것을 잃었어요. 울고 따지면서도 하나님을 떠나지 않았고, 끝내 귀로만 듣던 하나님을 눈으로 뵈었다고 고백합니다.', v: ['욥기 42:5', '이제는 눈으로 주를 뵙는다고 했어요.'], look: { robe: 'robe_kitty_plain', hair: 'hair_wave', hairColor: 'gray', beard: '#a7aab3', beardLong: 1, mood: 'sad' }, s: 'storm' },
  19: { n: '목동 다윗', a: '수금을 타던 들판의 시인', d: '양을 치며 하나님을 목자라고 노래했어요. 기쁠 때도 무서울 때도 죄지었을 때도 모두 노래와 기도로 하나님께 가져갔습니다.', v: ['시편 23:1', '하나님이 목자시니 부족함이 없다고 노래했어요.'], look: { robe: 'robe_green', hair: 'hair_curly', hairColor: 'auburn', handR: 'harp', pet: 'pet_lamb', child: 1, mood: 'cheer' }, s: 'garden' },
  20: { n: '솔로몬', a: '지혜를 구한 왕', d: '무엇을 줄까 물으셨을 때 듣는 마음을 구했어요. 삼천 가지 잠언을 말한 그의 지혜는 하나님을 두려워하는 데서 시작했습니다.', v: ['잠언 1:7', '하나님을 경외하는 것이 지식의 시작이라고 가르쳤어요.'], look: { robe: 'robe_gold', head: 'crown_diamond', hair: 'hair_wave', hairColor: 'black', beard: '#3a2c26', handR: 'scroll' }, s: 'palace' },
  21: { n: '전도자', a: '해 아래 모든 것을 살펴본 사람', d: '재물도 즐거움도 지혜도 다 가져 보고 바람을 잡는 것 같다고 했어요. 그 끝에서 하나님을 기억하라고 일러 줍니다.', v: ['전도서 12:13', '하나님을 경외하고 그 말씀을 지키는 것이 사람의 본분이라고 했어요.'], look: { robe: 'robe_purple', head: 'veil', veil: '#efe4c4', beard: '#e8e4da', beardLong: 1, handR: 'staff' }, s: 'sunset' },
  22: { n: '술람미 여인', a: '포도원의 사랑 노래', d: '햇볕에 그을린 얼굴로 포도원을 지키던 여인이에요. 서로를 향한 두 사람의 노래가 봄꽃과 향기로 가득합니다.', v: ['아가 8:7', '많은 물도 사랑을 끄지 못한다고 노래했어요.'], look: { skin: 's2', robe: 'robe_pink', hair: 'hair_long', hairColor: 'black', head: 'halo_flower', handR: 'bouquet', mood: 'cheer' }, s: 'garden' },
  23: { n: '이사야', a: '보좌를 본 선지자', d: '성전에서 높이 들린 보좌를 보고 엎드렸어요. 숯불이 입술에 닿은 뒤 「나를 보내소서」라고 대답하고 고난받는 종을 전했습니다.', v: ['이사야 6:8', '내가 여기 있으니 나를 보내 달라고 했어요.'], look: { robe: 'robe_linen', hair: 'hair_wave', hairColor: 'brown', beard: '#6b4428', handR: 'scroll' }, s: 'throne', p: 'coal' },
  24: { n: '예레미야', a: '눈물로 말씀을 전한 사람', d: '어려서 부르심을 받아 사십 년 동안 외쳤지만 거의 아무도 듣지 않았어요. 그래도 새 언약의 소망을 적어 남겼습니다.', v: ['예레미야 31:33', '마음에 법을 새겨 주시겠다고 약속하셨어요.'], look: { robe: 'robe_brown', hair: 'hair_wave', hairColor: 'black', beard: '#3a2c26', mood: 'sad' }, s: 'ruins', p: 'jar' },
  25: { n: '애가의 시인', a: '무너진 도성 곁에서 운 사람', d: '불탄 예루살렘을 보며 글자 순서를 맞춘 슬픔의 노래를 지었어요. 가장 깊은 슬픔 한가운데서 아침마다 새로운 긍휼을 노래합니다.', v: ['예레미야애가 3:22-23', '하나님의 긍휼이 아침마다 새롭다고 노래했어요.'], look: { robe: 'robe_kitty_plain', head: 'veil', veil: '#cfc3a4', beard: '#6b5a4a', handR: 'scroll', mood: 'sad' }, s: 'ruins' },
  26: { n: '에스겔', a: '마른 뼈가 살아나는 것을 본 사람', d: '포로들의 마을 그발 강가에서 하나님의 영광을 보았어요. 골짜기의 마른 뼈가 큰 군대로 일어나는 환상을 전했습니다.', v: ['에스겔 36:26', '굳은 마음 대신 부드러운 새 마음을 주신다고 하셨어요.'], look: { robe: 'robe_pearl', head: 'turban', beard: '#8a7a6a' }, s: 'river', p: 'wheels' },
  27: { n: '다니엘', a: '사자 굴에서도 기도한 사람', d: '소년 때 바벨론에 끌려가 네 왕의 시대를 살았어요. 기도하면 사자 굴에 던진다는 법이 나와도 늘 하던 대로 창을 열고 무릎을 꿇었습니다.', v: ['다니엘 6:10', '전에 하던 대로 하루 세 번 감사하며 기도했어요.'], look: { robe: 'robe_purple', hair: 'hair_side', hairColor: 'black', beard: '#a7aab3', pet: 'pet_lion_plain' }, s: 'cave' },
  28: { n: '호세아', a: '떠난 아내를 다시 데려온 사람', d: '자꾸 떠나는 아내 고멜을 값을 치르고 데려왔어요. 그 아픈 사랑으로 하나님이 이스라엘을 얼마나 사랑하시는지 보여 주었습니다.', v: ['호세아 6:1', '하나님께로 돌아가자, 싸매어 주신다고 했어요.'], look: { robe: 'robe_red', hair: 'hair_short', hairColor: 'brown', beard: '#6b4428' }, s: 'sunset', p: 'heart' },
  29: { n: '요엘', a: '메뚜기 떼 앞에서 나팔을 분 사람', d: '메뚜기가 들판을 다 먹어 버린 때 백성을 불러 모았어요. 마음을 찢고 돌아오면 모든 사람에게 하나님의 영을 부어 주신다고 전했습니다.', v: ['요엘 2:28', '하나님의 영을 모든 사람에게 부어 주신다고 하셨어요.'], look: { robe: 'robe_brown', hair: 'hair_curly', hairColor: 'black', beard: '#3a2c26' }, s: 'field', p: 'locust' },
  30: { n: '아모스', a: '다림줄을 든 목자', d: '양을 치고 뽕나무를 가꾸던 시골 사람이에요. 부자들이 가난한 사람을 짓밟는 도시로 가서 정의를 외쳤습니다.', v: ['아모스 5:24', '정의가 물같이 흐르게 하라고 했어요.'], look: { robe: 'robe_green', head: 'veil', veil: '#e9d3a8', beard: '#5a3a26', handR: 'staff', pet: 'pet_lamb' }, s: 'desert', p: 'plumb' },
  31: { n: '오바댜', a: '바위 위의 교만을 꾸짖은 사람', d: '구약에서 가장 짧은 책을 남겼어요. 형제가 무너질 때 구경하며 기뻐한 에돔에게, 독수리처럼 높이 있어도 내려오게 되리라 전했습니다.', v: ['오바댜 1:15', '행한 대로 돌아온다고 경고했어요.'], look: { robe: 'robe_linen', hair: 'hair_short', hairColor: 'gray', beard: '#a7aab3', handR: 'scroll' }, s: 'cliff' },
  32: { n: '요나', a: '물고기 배 속의 선지자', d: '니느웨로 가라는 말씀에 반대쪽 배를 탔어요. 사흘 밤낮을 큰 물고기 배 속에서 지내고, 원수까지 아끼시는 하나님을 배웁니다.', v: ['요나 2:9', '구원은 하나님께 속했다고 기도했어요.'], look: { robe: 'robe_linen', hair: 'hair_spiky', hairColor: 'brown', beard: '#6b4428', mood: 'cheer' }, s: 'deep', p: 'whale' },
  33: { n: '미가', a: '베들레헴을 가리킨 사람', d: '시골 모레셋에서 올라와 두 나라의 수도를 향해 외쳤어요. 작은 베들레헴에서 다스릴 분이 나오신다고 칠백 년 앞서 전했습니다.', v: ['미가 6:8', '정의를 행하고 인자를 사랑하며 겸손히 함께 걷는 것을 바라세요.'], look: { robe: 'robe_brown', head: 'veil', veil: '#dfe7b6', beard: '#5a3a26', handR: 'staff' }, s: 'bethlehem' },
  34: { n: '나훔', a: '위로라는 이름의 선지자', d: '그의 이름은 위로라는 뜻이에요. 온 세상을 괴롭히던 니느웨가 무너질 것을 전해, 떨고 있던 유다에게 위로가 되었습니다.', v: ['나훔 1:7', '하나님은 선하시고 환난 날에 산성이 되신다고 했어요.'], look: { robe: 'robe_green', head: 'turban', beard: '#8a7a6a', handR: 'scroll' }, s: 'walls' },
  35: { n: '하박국', a: '망대에 서서 기다린 사람', d: '왜 악을 그냥 두시느냐고 하나님께 물었어요. 망대에 올라 대답을 기다렸고, 무화과나무에 열매가 없어도 기뻐하겠다고 노래합니다.', v: ['하박국 2:4', '의인은 믿음으로 살리라는 대답을 들었어요.'], look: { robe: 'robe_kitty_plain', hair: 'hair_wave', hairColor: 'brown', beard: '#6b4428', handR: 'staff' }, s: 'tower' },
  36: { n: '스바냐', a: '기뻐 노래하시는 하나님을 전한 사람', d: '요시야 왕 때 여호와의 날이 가깝다고 외쳤어요. 책의 끝에서는 백성을 보고 기쁨을 이기지 못해 노래하시는 하나님을 보여 줍니다.', v: ['스바냐 3:17', '너를 잠잠히 사랑하시며 기뻐하신다고 전했어요.'], look: { robe: 'robe_purple', hair: 'hair_short', hairColor: 'black', beard: '#3a2c26', handL: 'lamp', mood: 'cheer' }, s: 'zion' },
  37: { n: '학개', a: '멈춘 공사를 다시 시작하게 한 사람', d: '성전 짓기를 멈춘 지 열여섯 해, 넉 달 동안 네 번 말씀을 전했어요. 스물나흘 만에 백성이 다시 연장을 들었습니다.', v: ['학개 2:4', '내가 함께하니 굳세게 일하라고 하셨어요.'], look: { robe: 'robe_linen', head: 'veil', veil: '#f0d9a0', beard: '#e8e4da' }, s: 'temple', p: 'stone' },
  38: { n: '스가랴', a: '등잔대와 나귀를 본 사람', d: '학개와 함께 성전을 짓던 백성을 북돋웠어요. 하룻밤에 여덟 가지 환상을 보았고, 나귀 타고 오시는 왕을 미리 전했습니다.', v: ['스가랴 4:6', '힘이 아니라 하나님의 영으로 된다고 하셨어요.'], look: { robe: 'robe_pearl', hair: 'hair_wave', hairColor: 'auburn', beard: '#8a4227', pet: 'pet_donkey' }, s: 'night', p: 'menorah' },
  39: { n: '말라기', a: '구약의 마지막 목소리', d: '마음이 식어 버린 예배를 안타까워하며 하나님과 백성의 대화를 적었어요. 그 뒤 사백 년을 사람들은 떠오를 해를 기다렸습니다.', v: ['말라기 4:2', '의로운 해가 떠올라 치료하는 빛을 비춘다고 했어요.'], look: { robe: 'robe_gold_plain', head: 'turban', beard: '#a7aab3', beardLong: 1, handR: 'scroll' }, s: 'sunrise' },
  40: { n: '마태', a: '세관에서 일어나 따라간 사람', d: '세금을 걷던 자리에서 「나를 따르라」는 말씀을 듣고 일어났어요. 예수님이 약속된 왕이심을 구약과 이어 꼼꼼히 적었습니다.', v: ['마태복음 28:20', '세상 끝날까지 항상 함께 있겠다고 하셨어요.'], look: { robe: 'robe_green', hair: 'hair_side', hairColor: 'black', beard: '#3a2c26', handR: 'scroll' }, s: 'galilee', p: 'coins' },
  41: { n: '마가', a: '다시 쓰임받은 젊은이', d: '바울의 첫 여행에서 중간에 돌아갔던 청년이에요. 뒷날 바울이 「나의 일에 유익하다」고 부르는 사람이 되어 가장 짧은 복음서를 남겼어요.', v: ['마가복음 10:45', '섬김을 받으러가 아니라 섬기러 오셨다고 적었어요.'], look: { robe: 'robe_red', hair: 'hair_spiky', hairColor: 'brown', handR: 'quill', mood: 'cheer' }, s: 'road' },
  42: { n: '누가', a: '사랑받는 의사', d: '처음부터 자세히 살펴 차례대로 적은 의사예요. 아픈 사람, 가난한 사람, 여인과 아이를 찾아가신 예수님을 따뜻하게 그렸습니다.', v: ['누가복음 19:10', '잃어버린 사람을 찾아 구원하러 오셨다고 적었어요.'], look: { robe: 'robe_linen', hair: 'hair_side', hairColor: 'brown', beard: '#6b4428', handR: 'quill' }, s: 'room', p: 'medic' },
  43: { n: '사마리아 여인', a: '우물가에서 물동이를 두고 간 사람', d: '한낮에 혼자 물을 길으러 왔다가 예수님을 만났어요. 물동이를 버려두고 마을로 달려가 「와서 보라」고 외쳤습니다.', v: ['요한복음 4:14', '영원히 목마르지 않는 물을 주신다고 하셨어요.'], look: { skin: 's2', robe: 'robe_red', hair: 'hair_long', hairColor: 'black', head: 'veil', veil: '#ffd9a8', mood: 'cheer' }, s: 'well', p: 'waterjar' },
  44: { n: '베드로', a: '물 위를 걷고 교회를 세운 어부', d: '세 번 모른다고 했던 어부가 오순절에 일어나 외쳤어요. 그날 삼천 명이 세례를 받고 교회가 시작되었습니다.', v: ['사도행전 4:20', '보고 들은 것을 말하지 않을 수 없다고 했어요.'], look: { robe: 'robe_brown', hair: 'hair_curly', hairColor: 'gray', beard: '#a7aab3', pet: 'pet_fish' }, s: 'galilee', p: 'tongue' },
  45: { n: '뵈뵈', a: '로마서를 품고 바다를 건넌 사람', d: '겐그레아 교회의 일꾼이에요. 바울은 그를 많은 사람의 보호자라 부르며 로마 교회에 부탁했고, 이 편지를 전한 사람으로 여겨집니다.', v: ['로마서 1:16', '복음은 믿는 모든 사람을 구원하는 하나님의 능력이에요.'], look: { robe: 'robe_purple', hair: 'hair_bun', hairColor: 'brown', handR: 'letter' }, s: 'ship' },
  46: { n: '브리스길라', a: '천막을 짓던 집 교회의 안주인', d: '남편 아굴라와 함께 천막을 만들며 바울을 도왔어요. 가는 곳마다 집을 열어 교회로 삼고 아볼로에게 말씀을 풀어 주었습니다.', v: ['고린도전서 13:13', '믿음, 소망, 사랑 가운데 제일은 사랑이에요.'], look: { robe: 'robe_green', hair: 'hair_braid', hairColor: 'auburn' }, s: 'tent', p: 'needle' },
  47: { n: '바울', a: '질그릇에 보배를 담은 사람', d: '매 맞고 갇히고 파선하면서도 낙심하지 않았어요. 약함을 자랑하며 그때가 곧 강한 때라고 고백한 사도입니다.', v: ['고린도후서 12:9', '은혜가 네게 족하다, 약할 때 온전해진다고 하셨어요.'], look: { robe: 'robe_red', hair: 'hair_bald', beard: '#5a3a26', handR: 'scroll' }, s: 'room', p: 'claypot' },
  48: { n: '바나바', a: '위로의 아들', d: '모두가 무서워하던 바울을 사도들에게 데려다주었어요. 밭을 팔아 나누고, 실패한 마가에게 한 번 더 기회를 준 사람입니다.', v: ['갈라디아서 5:22-23', '성령의 열매는 사랑과 기쁨과 화평이에요.'], look: { robe: 'robe_kitty_plain', hair: 'hair_short', hairColor: 'brown', beard: '#6b4428', beardLong: 1, mood: 'cheer' }, s: 'road', p: 'fruit' },
  49: { n: '두기고', a: '편지를 들고 걸은 신실한 일꾼', d: '바울의 편지를 에베소와 골로새까지 전한 사람이에요. 바울은 그를 사랑받는 형제라 부르며 소식을 맡겼습니다.', v: ['에베소서 6:11', '하나님의 전신 갑주를 입으라고 전했어요.'], look: { robe: 'robe_green', head: 'helmet_silver', chest: 'chest_silver', belt: 'belt_silver', feet: 'feet_silver', handL: 'shield_silver', handR: 'letter' }, s: 'road' },
  50: { n: '루디아', a: '유럽의 첫 교회를 연 자색 옷감 장수', d: '강가 기도 모임에서 말씀을 듣고 마음이 열렸어요. 온 집이 세례를 받고 자기 집을 빌립보 교회로 내어놓았습니다.', v: ['빌립보서 4:4', '주 안에서 항상 기뻐하라고 했어요.'], look: { robe: 'robe_purple', hair: 'hair_bun', hairColor: 'black', chest: 'neck_pearl', mood: 'cheer' }, s: 'river', p: 'cloth' },
  51: { n: '에바브라', a: '밤낮 애써 기도한 목자', d: '고향 골로새에 교회를 세운 사람이에요. 멀리 로마에서도 교회 식구들이 굳게 서기를 늘 애써 기도했습니다.', v: ['골로새서 3:17', '무엇을 하든 주 예수의 이름으로 하라고 했어요.'], look: { robe: 'robe_linen', hair: 'hair_side', hairColor: 'black', beard: '#3a2c26' }, s: 'room', p: 'pray' },
  52: { n: '야손', a: '바울을 숨겨 준 데살로니가 사람', d: '바울 일행을 자기 집에 맞았다가 성난 사람들에게 끌려갔어요. 이런 어려움 속에서도 교회는 믿음의 본이 되었습니다.', v: ['데살로니가전서 5:16-18', '항상 기뻐하고 쉬지 말고 기도하고 모든 일에 감사하라고 했어요.'], look: { robe: 'robe_brown', hair: 'hair_curly', hairColor: 'auburn', beard: '#8a4227' }, s: 'door' },
  53: { n: '아리스다고', a: '끝까지 함께 간 데살로니가 사람', d: '에베소의 소동에서도, 로마로 가는 배에서도 바울 곁에 있었어요. 흔들리지 말고 묵묵히 일하라는 편지를 몸으로 산 사람입니다.', v: ['데살로니가후서 3:13', '선을 행하다가 낙심하지 말라고 했어요.'], look: { robe: 'robe_green', hair: 'hair_short', hairColor: 'black', beard: '#3a2c26', handR: 'staff' }, s: 'ship' },
  54: { n: '디모데', a: '젊지만 본이 된 목회자', d: '할머니와 어머니에게 말씀을 배운 청년이에요. 몸이 약하고 나이가 어렸지만 바울은 큰 에베소 교회를 그에게 맡겼습니다.', v: ['디모데전서 4:12', '젊다고 업신여김받지 말고 본이 되라고 했어요.'], look: { robe: 'robe_linen', hair: 'hair_side', hairColor: 'auburn', handR: 'scroll' }, s: 'pillars' },
  55: { n: '로이스', a: '믿음을 물려준 할머니', d: '디모데의 외할머니예요. 거짓 없는 믿음이 로이스에게서 딸 유니게에게, 다시 손자 디모데에게 이어졌습니다.', v: ['디모데후서 3:15', '어려서부터 배운 성경이 구원의 지혜를 준다고 했어요.'], look: { robe: 'robe_pink', hair: 'hair_bun', hairColor: 'gray', head: 'veil_soft', veil: '#fff1f6', handL: 'lamp', mood: 'cheer' }, s: 'room' },
  56: { n: '디도', a: '섬에 남아 교회를 세운 사람', d: '거칠다고 소문난 그레데섬에 남아 마을마다 일꾼을 세웠어요. 갈등이 있던 고린도 교회를 달래 준 것도 그였습니다.', v: ['디도서 2:11', '모든 사람을 구원하는 은혜가 나타났다고 했어요.'], look: { robe: 'robe_red', hair: 'hair_short', hairColor: 'blond', beard: '#a87f35' }, s: 'island' },
  57: { n: '오네시모', a: '종에서 형제가 된 사람', d: '주인집에서 달아났다가 로마에서 바울을 만나 믿게 되었어요. 바울은 그를 자기 심장이라 부르며 형제로 맞아 달라고 부탁합니다.', v: ['빌레몬서 1:16', '이제는 종이 아니라 사랑받는 형제라고 했어요.'], look: { skin: 's3', robe: 'robe_kitty_plain', hair: 'hair_curly', hairColor: 'black', handR: 'letter', mood: 'cheer' }, s: 'door' },
  58: { n: '멜기세덱', a: '떡과 포도주를 든 살렘 왕', d: '아브라함을 축복한 왕이자 제사장이에요. 히브리서는 그를 통해 영원한 대제사장이신 예수님을 보여 줍니다.', v: ['히브리서 4:16', '은혜의 보좌 앞에 담대히 나아가자고 했어요.'], look: { robe: 'robe_pearl', head: 'crown_ruby', hair: 'hair_wave', hairColor: 'platinum', beard: '#efe4c4', beardLong: 1 }, s: 'throne', p: 'bread' },
  59: { n: '야고보', a: '무릎으로 기도한 예수님의 동생', d: '처음에는 믿지 않던 동생이 부활하신 예수님을 만나 예루살렘 교회의 기둥이 되었어요. 믿음은 삶으로 드러난다고 가르쳤습니다.', v: ['야고보서 1:22', '듣기만 하지 말고 행하는 사람이 되라고 했어요.'], look: { robe: 'robe_linen', head: 'veil', veil: '#e9d3a8', beard: '#6b4428', beardLong: 1 }, s: 'pillars', p: 'pray' },
  60: { n: '실루아노', a: '베드로의 편지를 도운 형제', d: '실라라고도 불러요. 빌립보 감옥에서 바울과 한밤중에 찬송했고, 베드로가 흩어진 신자들에게 편지를 쓰는 것을 도왔습니다.', v: ['베드로전서 5:7', '염려를 다 맡기라, 돌보신다고 했어요.'], look: { robe: 'robe_brown', hair: 'hair_wave', hairColor: 'brown', beard: '#6b4428', handR: 'letter', mood: 'cheer' }, s: 'prison' },
  61: { n: '노아', a: '비를 기다리며 배를 지은 사람', d: '베드로는 그를 의를 전파한 사람이라고 불러요. 아무도 믿지 않을 때 말씀대로 배를 지었고, 무지개 아래에서 새 땅을 밟았습니다.', v: ['베드로후서 3:9', '더딘 것이 아니라 모두 돌아오기를 기다리신다고 했어요.'], look: { robe: 'robe_green', head: 'veil', veil: '#f3e3bd', beard: '#e8e4da', beardLong: 1, pet: 'pet_dove', mood: 'cheer' }, s: 'rainbow', p: 'ark' },
  62: { n: '사도 요한', a: '사랑을 전한 제자', d: '예수님 품에 기대어 앉던 제자예요. 나이가 들어서도 귀로 듣고 눈으로 보고 손으로 만진 생명의 말씀을 전하며 서로 사랑하라고 했습니다.', v: ['요한일서 4:19', '먼저 사랑하셨기에 우리도 사랑한다고 했어요.'], look: { robe: 'robe_red', hair: 'hair_wave', hairColor: 'auburn', handR: 'quill' }, s: 'sunset', p: 'heart' },
  63: { n: '택하심을 받은 부녀', a: '진리 안에서 자녀를 기른 사람', d: '요한이 편지를 보낸 분이에요. 한 어머니일 수도, 한 교회를 가리키는 말일 수도 있어요. 자녀들이 진리 안에서 걷는 것을 요한이 기뻐했습니다.', v: ['요한이서 1:6', '사랑은 그 계명을 따라 걷는 것이라고 했어요.'], look: { robe: 'robe_pearl', hair: 'hair_bun', hairColor: 'brown', head: 'veil_soft', veil: '#ffe1e7', handR: 'letter' }, s: 'garden' },
  64: { n: '가이오', a: '나그네를 맞아 준 사람', d: '낯선 전도자들을 집에 들이고 길 떠날 때 도와주었어요. 요한은 영혼이 잘됨같이 범사가 잘되기를 빌어 줍니다.', v: ['요한삼서 1:4', '자녀들이 진리 안에서 걷는 것보다 큰 기쁨이 없다고 했어요.'], look: { robe: 'robe_green', hair: 'hair_side', hairColor: 'brown', beard: '#6b4428', mood: 'cheer' }, s: 'door', p: 'bread' },
  65: { n: '에녹', a: '하나님과 함께 걸은 사람', d: '유다서가 이름을 불러 준 아담의 칠 대손이에요. 삼백 년을 하나님과 동행하다가 하나님이 데려가셨습니다(창세기 5장).', v: ['유다서 1:24', '넘어지지 않게 지켜 주시는 분께 영광을 돌려요.'], look: { robe: 'robe_star', hair: 'hair_wave', hairColor: 'platinum', beard: '#efe4c4', handR: 'staff' }, s: 'sunrise' },
  66: { n: '밧모섬의 요한', a: '새 하늘과 새 땅을 본 사람', d: '섬에 갇힌 늙은 사도에게 하늘 문이 열렸어요. 일곱 교회에 편지를 쓰고, 눈물을 닦아 주시는 하나님과 새 예루살렘을 적었습니다.', v: ['요한계시록 21:4', '모든 눈물을 닦아 주시고 다시는 죽음이 없다고 했어요.'], look: { robe: 'robe_pearl', hair: 'hair_wave', hairColor: 'gray', beard: '#e8e4da', beardLong: 1, handR: 'quill', mood: 'cheer' }, s: 'newcity' },
};

/* ---------- 카드에만 쓰는 그림 ---------- */
const CL = '#4a382c';
const cs = (w = 2.4) => `stroke="${CL}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
function sceneArt(s) {
  const sky = (a, b) => `<defs><linearGradient id="cs${s}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="200" height="250" fill="url(#cs${s})"/>`;
  const ground = (c, d) => `<path d="M0 200 Q60 184 110 194 T200 190 V250 H0Z" fill="${c}"/><path d="M0 218 Q80 204 140 216 T200 212 V250 H0Z" fill="${d}"/>`;
  const stars = [[18, 26], [44, 58], [70, 18], [104, 34], [138, 14], [166, 44], [186, 20], [28, 92], [180, 88], [152, 72], [12, 128], [190, 124]].map(([x, y], i) => sparkle(x, y, i % 3 ? 3 : 5.5, '#fff3b8')).join('');
  switch (s) {
    case 'night': return `${sky('#2f3a1c', '#7a7a3a')}${stars}${ground('#5a6a2c', '#475620')}`;
    case 'sea': return `${sky('#fff0b8', '#ffe39a')}<path d="M0 250 V60 Q24 74 34 110 Q52 150 58 250Z M200 250 V60 Q176 74 166 110 Q148 150 142 250Z" fill="#8fbf9b" ${cs(2)}/><path d="M10 100 q12 8 16 28 M8 150 q18 10 26 40 M190 100 q-12 8 -16 28 M192 150 q-18 10 -26 40" fill="none" stroke="#dff0d6" stroke-width="4" stroke-linecap="round"/><path d="M44 250 Q70 190 100 186 Q130 190 156 250Z" fill="#e9cf8d"/>`;
    case 'tent': return `${sky('#fff3c4', '#fbe6b4')}<circle cx="164" cy="40" r="16" fill="#fffdf0"/><path d="M6 206 L64 84 L122 206Z" fill="#d9a56a" ${cs(2)}/><path d="M64 84 L50 206 H78Z" fill="#8a5a36"/><path d="M118 206 L160 120 L202 206Z" fill="#e8bd86" ${cs(2)}/>${ground('#e6cf90', '#dabf78')}`;
    case 'desert': return `${sky('#ffe7a8', '#fff6d8')}<circle cx="156" cy="46" r="20" fill="#fffdf0"/><path d="M0 178 Q40 140 90 172 Q140 132 200 170 V250 H0Z" fill="#efd08a"/>${ground('#e6be72', '#d9ac5c')}`;
    case 'walls': return `${sky('#ffeeb6', '#fff9e0')}<path d="M0 104 h16 v-12 h18 v12 h16 v-12 h18 v12 h16 v-12 h18 v12 h16 v-12 h18 v12 h16 v-12 h18 v12 h16 v-12 h14 V206 H0Z" fill="#e2c58c" ${cs(2)}/><path d="M0 128 H200 M0 152 H200 M0 176 H200 M24 104 V128 M72 104 V128 M124 104 V128 M174 104 V128 M48 128 V152 M100 128 V152 M150 128 V152 M22 152 V176 M176 152 V176" stroke="#c4a264" stroke-width="2"/>${ground('#d6cf8e', '#c3c076')}`;
    case 'palm': return `${sky('#fff0b4', '#fffbe4')}<path d="M34 206 Q42 130 36 70" stroke="#a9743f" stroke-width="13" fill="none" stroke-linecap="round"/><g fill="#7f9a3a" ${cs(2)}><path d="M36 70 Q-2 56 -12 92 Q14 76 36 74Z"/><path d="M36 70 Q74 48 92 80 Q64 72 36 74Z"/><path d="M36 70 Q18 28 -8 40 Q20 48 34 70Z"/><path d="M36 70 Q50 24 80 34 Q54 46 38 70Z"/></g>${ground('#d3dd98', '#bccb7a')}`;
    case 'field': return `${sky('#fff2bd', '#fffbe6')}<circle cx="40" cy="44" r="18" fill="#fffdf0"/>${ground('#f0cf6b', '#e5bd4d')}${Array.from({ length: 13 }, (_, i) => `<path d="M${8 + i * 15.5} 214 q-3 -26 2 -46" stroke="#c79a2e" stroke-width="2.4" fill="none"/><ellipse cx="${10 + i * 15.5}" cy="164" rx="4" ry="9" fill="#efc64c" stroke="#c79a2e" stroke-width="1.4"/>`).join('')}`;
    case 'room': return `${sky('#f3dcb0', '#fbeecd')}<rect x="126" y="34" width="50" height="58" rx="24" fill="#fff8d6" ${cs(2)}/><path d="M151 34 V92 M126 66 H176" stroke="#c9a566" stroke-width="2.5"/><path d="M18 60 H72 M18 60 V52 M72 60 V52" ${cs(2.4)}/><path d="M24 60 V42 H34 V60 M36 60 V46 H44 V60 M46 60 V40 H54 V60" fill="#d99a7a" ${cs(1.8)}/><path d="M0 200 H200 V250 H0Z" fill="#d6aa6e"/><path d="M0 220 H200 M60 200 V220 M140 200 V220 M100 220 V250" stroke="#bd8f54" stroke-width="2"/>`;
    case 'zion': return bgArt('bg_dawn') + `<g fill="#f7e3b0" ${cs(2)}><path d="M20 172 V120 H52 V98 H84 V120 H116 V104 H150 V122 H184 V172Z"/></g><path d="M62 172 V142 Q68 132 74 142 V172Z M124 172 V146 Q131 136 138 146 V172Z" fill="#c99a5b"/>${ground('#d3dd98', '#bccb7a')}`;
    case 'mountain': return `${sky('#ffdca0', '#fff3cf')}<path d="M-10 210 L56 70 L92 130 L128 60 L214 210Z" fill="#c9a86e" ${cs(2)}/><path d="M56 70 L40 104 L58 96 L70 108Z M128 60 L112 96 L130 86 L148 100Z" fill="#f7ecd0"/>${ground('#c5c77e', '#adb566')}`;
    case 'river': return `${sky('#fff2c2', '#fffbe8')}<path d="M0 176 Q50 150 104 172 T200 160 V250 H0Z" fill="#cfdd94"/><path d="M-6 236 Q50 196 110 214 T210 196 V232 Q150 226 104 240 T-6 260Z" fill="#a5cfa8" ${cs(1.6)}/><path d="M20 226 q14 -8 28 -4 M130 216 q16 -6 30 -4" stroke="#e8f5dd" stroke-width="3" fill="none" stroke-linecap="round"/><g stroke="#7f9a3a" stroke-width="3" fill="none" stroke-linecap="round"><path d="M16 200 V150 M24 204 V160 M182 192 V146 M190 196 V158"/></g>`;
    case 'temple': return `${sky('#fff0b8', '#fffbe4')}<path d="M24 96 L100 54 L176 96Z" fill="#f4d679" ${cs(2)}/><rect x="28" y="96" width="144" height="12" fill="#f7e3b0" ${cs(2)}/><g fill="#fff8e2" ${cs(2)}><rect x="34" y="108" width="15" height="92"/><rect x="64" y="108" width="15" height="92"/><rect x="121" y="108" width="15" height="92"/><rect x="151" y="108" width="15" height="92"/></g><rect x="84" y="118" width="32" height="82" fill="#c99a5b"/>${ground('#e9d6a0', '#dcc587')}`;
    case 'palace': return bgArt('bg_palace');
    case 'road': return `${sky('#ffeab0', '#fffbe6')}<circle cx="42" cy="46" r="17" fill="#fffdf0"/>${ground('#d3dd98', '#bccb7a')}<path d="M84 250 Q120 222 96 206 Q82 194 112 186 L120 188 Q100 198 116 208 Q150 226 134 250Z" fill="#f3dfa8"/>`;
    case 'storm': return `${sky('#8f8a5a', '#d8cf9a')}<g fill="#f3ecd0" opacity=".85"><ellipse cx="46" cy="42" rx="46" ry="20"/><ellipse cx="136" cy="30" rx="56" ry="22"/><ellipse cx="178" cy="60" rx="34" ry="15"/></g><path d="M40 60 L28 96 H42 L32 130" fill="none" stroke="#ffe27a" stroke-width="5" stroke-linejoin="round"/><path d="M168 74 L158 104 H170 L162 132" fill="none" stroke="#ffe27a" stroke-width="4" stroke-linejoin="round"/>${ground('#b7ab6c', '#a09457')}`;
    case 'garden': return bgArt('bg_garden');
    case 'sunset': return `${sky('#f6b48f', '#ffe9b0')}<circle cx="100" cy="150" r="50" fill="#fff0b0"/><circle cx="100" cy="150" r="70" fill="#fff0b0" opacity=".35"/>${ground('#c7a35c', '#b28d49')}`;
    case 'throne': return `<defs><radialGradient id="csthrone" cx=".5" cy=".3" r=".9"><stop offset="0" stop-color="#fffef2"/><stop offset=".5" stop-color="#ffeaa0"/><stop offset="1" stop-color="#eebf4a"/></radialGradient></defs><rect width="200" height="250" fill="url(#csthrone)"/><g stroke="#fffbe0" stroke-width="7" opacity=".7">${[-64, -40, -16, 16, 40, 64].map((a) => `<path d="M100 80 L${(100 + Math.sin((a * Math.PI) / 180) * 190).toFixed(0)} ${(80 - Math.cos((a * Math.PI) / 180) * 190).toFixed(0)}"/>`).join('')}</g>${[[26, 60], [174, 60], [50, 26], [150, 26]].map(([x, y]) => sparkle(x, y, 8)).join('')}${ground('#f5d777', '#eac65c')}`;
    case 'ruins': return `${sky('#d9c79a', '#f3e6c2')}<g fill="#d5b880" ${cs(2)}><path d="M8 206 V120 L22 112 L30 130 L44 124 V206Z"/><path d="M150 206 V96 L164 108 L174 92 L192 110 V206Z"/></g><path d="M22 206 V160 Q28 150 34 160 V206Z" fill="#7a5a36"/><g fill="#c4a76c" ${cs(1.8)}><path d="M54 210 l14 -12 14 6 -4 12z"/><path d="M122 212 l10 -10 16 4 2 10z"/></g>${ground('#c9b27a', '#b59c63')}`;
    case 'cave': return `<rect width="200" height="250" fill="#7a6236"/><path d="M14 250 V96 Q30 22 100 20 Q170 22 186 96 V250Z" fill="#b2925a"/><path d="M64 0 H136 L126 60 H74Z" fill="#fff0b0" opacity=".75"/><path d="M0 214 Q100 200 200 214 V250 H0Z" fill="#8f7444"/>`;
    case 'cliff': return `${sky('#ffe4a8', '#fff6d8')}<path d="M-6 250 V112 L34 96 L52 120 L70 104 V250Z M130 250 V84 L160 68 L176 90 L206 78 V250Z" fill="#c98f62" ${cs(2)}/><path d="M10 140 q20 8 40 0 M140 120 q24 10 56 2 M12 176 q24 8 46 2 M136 166 q30 10 64 0" stroke="#a86f45" stroke-width="3" fill="none"/><path d="M84 46 q10 -12 18 0 q10 -12 20 -2 q-12 0 -19 10 q-7 -10 -19 -8z" fill="#5a3a26"/>${ground('#d9ab78', '#c79661')}`;
    case 'deep': return `${sky('#a9d3b0', '#4f8a68')}<path d="M0 40 q25 -12 50 0 t50 0 t50 0 t50 0" fill="none" stroke="#e8f7e4" stroke-width="5" stroke-linecap="round"/><g fill="none" stroke="#e8f7e4" stroke-width="2.4">${[[24, 90, 6], [40, 120, 4], [176, 86, 7], [160, 64, 4], [184, 130, 5]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><path d="M20 250 q-10 -34 4 -60 q10 26 4 60z M176 250 q-10 -30 6 -54 q8 24 4 54z" fill="#5f8a3a"/>`;
    case 'bethlehem': return `${sky('#4a5426', '#b3a95c')}${stars}<path d="M100 28 L104 46 L122 50 L104 54 L100 92 L96 54 L78 50 L96 46Z" fill="#fff8cf"/><g fill="#e9cf93" ${cs(2)}><path d="M10 196 V158 H44 V196Z M44 196 V146 H82 V196Z M124 196 V154 H156 V196Z M156 196 V164 H190 V196Z"/></g><g fill="#ffe27a"><rect x="22" y="170" width="9" height="11"/><rect x="58" y="160" width="9" height="12"/><rect x="136" y="166" width="9" height="12"/></g>${ground('#8b9444', '#737c35')}`;
    case 'tower': return `${sky('#ffdf9c', '#fff6d6')}<path d="M8 210 V74 H4 V50 H16 V60 H26 V50 H38 V60 H48 V50 H60 V74 H56 V210Z" fill="#dcbd84" ${cs(2)}/><rect x="24" y="90" width="14" height="20" rx="7" fill="#8a6a3c"/><path d="M8 132 H56 M8 164 H56" stroke="#c09c5e" stroke-width="2"/>${ground('#d3cf8a', '#bdbb70')}`;
    case 'sunrise': return `${sky('#ffcf8a', '#fffbe0')}<g stroke="#fff3b8" stroke-width="8" opacity=".85">${[-75, -50, -25, 0, 25, 50, 75].map((a) => `<path d="M100 176 L${(100 + Math.sin((a * Math.PI) / 180) * 210).toFixed(0)} ${(176 - Math.cos((a * Math.PI) / 180) * 210).toFixed(0)}"/>`).join('')}</g><circle cx="100" cy="176" r="56" fill="#ffe27a"/>${ground('#d6c878', '#c2b563')}`;
    case 'galilee': return `${sky('#fff0ba', '#fffbe6')}<path d="M0 150 Q40 122 84 146 Q130 118 200 144 V172 H0Z" fill="#b5c676"/><rect y="162" width="200" height="52" fill="#a5cfa8"/><path d="M14 182 h26 M72 194 h30 M140 180 h34" stroke="#e8f5dd" stroke-width="3" stroke-linecap="round"/><path d="M150 168 h34 l-6 12 h-22z" fill="#a46b3f" ${cs(1.8)}/><path d="M166 166 V132 L184 162Z" fill="#fffdf0" ${cs(1.8)}/><path d="M0 206 Q100 194 200 206 V250 H0Z" fill="#ecd59a"/>`;
    case 'well': return `${sky('#fff0b4', '#fffbe4')}<circle cx="152" cy="44" r="20" fill="#fffdf0"/><path d="M0 170 L50 118 L96 164 L150 110 L200 160 V250 H0Z" fill="#cbd68d"/>${ground('#e3cd8c', '#d5bb74')}<g ${cs(2.2)}><path d="M8 210 V178 Q34 166 62 178 V210 Q34 222 8 210Z" fill="#d9bd88"/><ellipse cx="35" cy="178" rx="27" ry="8" fill="#6b8a62"/></g><path d="M8 194 Q34 206 62 194 M24 186 V214 M46 186 V214" stroke="#b8985e" stroke-width="2" fill="none"/>`;
    case 'ship': return `${sky('#ffecb0', '#fffbe6')}<path d="M100 150 V30" stroke="#8a5a36" stroke-width="7"/><path d="M42 44 Q100 30 158 44 Q170 88 156 124 Q100 110 44 124 Q30 88 42 44Z" fill="#fff8e2" ${cs(2)}/><path d="M70 40 V118 M130 40 V118" stroke="#e58ea1" stroke-width="7" opacity=".75"/><path d="M0 206 q25 -14 50 0 t50 0 t50 0 t50 0 V250 H0Z" fill="#a5cfa8"/><path d="M-6 196 H206 L186 236 H14Z" fill="#b57a48" ${cs(2)}/><path d="M4 210 H196" stroke="#8f5c32" stroke-width="3"/>`;
    case 'door': return `${sky('#f6e2b4', '#fdf3d6')}<rect x="18" y="28" width="164" height="180" fill="#edd3a0" ${cs(2)}/><path d="M56 208 V104 Q56 62 100 62 Q144 62 144 104 V208Z" fill="#8a5a36" ${cs(2.4)}/><path d="M66 208 V106 Q66 72 100 72 Q134 72 134 106 V208Z" fill="#fff3bc"/><path d="M30 60 h14 v14 h-14z M156 60 h14 v14 h-14z" fill="#c99a5b"/>${ground('#d8c48a', '#c7b073')}`;
    case 'pillars': return `${sky('#fff2c4', '#fffbe8')}<g fill="#fffaf0" ${cs(2)}><rect x="14" y="40" width="22" height="166"/><rect x="164" y="40" width="22" height="166"/><rect x="8" y="28" width="34" height="13" rx="3"/><rect x="158" y="28" width="34" height="13" rx="3"/></g><path d="M21 44 V204 M29 44 V204 M171 44 V204 M179 44 V204" stroke="#e3d3a8" stroke-width="2"/>${ground('#e5d59c', '#d6c384')}`;
    case 'island': return `${sky('#fff0b8', '#fffbe6')}<rect y="150" width="200" height="60" fill="#a5cfa8"/><path d="M10 166 h28 M160 176 h30 M80 160 h26" stroke="#e8f5dd" stroke-width="3" stroke-linecap="round"/><path d="M0 214 Q30 186 100 188 Q170 186 200 214 V250 H0Z" fill="#dfc988"/><path d="M168 196 Q172 150 164 118" stroke="#a9743f" stroke-width="8" fill="none"/><g fill="#7f9a3a" ${cs(1.8)}><path d="M164 118 Q138 106 130 130 Q148 120 164 121Z M164 118 Q190 104 202 126 Q182 120 164 121Z M164 118 Q154 92 136 98 Q154 104 163 118Z"/></g>`;
    case 'prison': return `<rect width="200" height="250" fill="#a48a56"/><path d="M0 40 H200 M0 80 H200 M0 120 H200 M0 160 H200 M40 0 V40 M120 0 V40 M80 40 V80 M160 40 V80 M40 80 V120 M130 80 V120 M80 120 V160 M170 120 V160" stroke="#8b7242" stroke-width="2.4"/><rect x="116" y="22" width="62" height="58" rx="6" fill="#ffefab" ${cs(2.4)}/><path d="M131 22 V80 M147 22 V80 M163 22 V80" ${cs(4)}/><path d="M116 80 L60 214 H196 L178 80Z" fill="#fff2b4" opacity=".28"/><path d="M0 204 H200 V250 H0Z" fill="#8a7040"/>`;
    case 'rainbow': return `${sky('#fff6d0', '#fffdf0')}${['#e58ea1', '#efa66a', '#f4d35e', '#a9c65a', '#7fae7a', '#b59ac0'].map((c, i) => `<path d="M${6 + i * 8} 196 A${94 - i * 8} ${94 - i * 8} 0 0 1 ${194 - i * 8} 196" fill="none" stroke="${c}" stroke-width="8"/>`).join('')}${ground('#c7d98a', '#afc76c')}`;
    case 'newcity': return `<defs><radialGradient id="csnewcity" cx=".5" cy=".35" r=".9"><stop offset="0" stop-color="#fffef2"/><stop offset=".55" stop-color="#ffedb0"/><stop offset="1" stop-color="#f5cf74"/></radialGradient></defs><rect width="200" height="250" fill="url(#csnewcity)"/><g stroke="#fffbe0" stroke-width="7" opacity=".75">${[-70, -46, -22, 0, 22, 46, 70].map((a) => `<path d="M100 120 L${(100 + Math.sin((a * Math.PI) / 180) * 200).toFixed(0)} ${(120 - Math.cos((a * Math.PI) / 180) * 200).toFixed(0)}"/>`).join('')}</g><g fill="#ffe79a" ${cs(2)}><path d="M6 200 V118 H20 V92 L32 74 L44 92 V126 H156 V92 L168 74 L180 92 V118 H194 V200Z"/><path d="M66 126 V98 L82 78 L98 98 V126Z M104 126 V88 L120 66 L136 88 V126Z" fill="#fff4c9"/></g><g fill="#fffdf2" ${cs(1.8)}><path d="M14 200 V162 Q24 148 34 162 V200Z M166 200 V162 Q176 148 186 162 V200Z"/></g>${[['#e58ea1', 8], ['#7fae7a', 30], ['#d3a127', 146], ['#b59ac0', 168]].map(([c, x]) => `<rect x="${x}" y="190" width="24" height="9" rx="3" fill="${c}"/>`).join('')}${ground('#f1d274', '#e6c258')}<path d="M88 250 Q96 222 84 198 H104 Q116 224 116 250Z" fill="#a5cfa8"/>`;
    default: return bgArt();
  }
}
/** 앞에 놓이는 물건 */
function propArt(p) {
  switch (p) {
    case 'tablets': return `<g transform="translate(14 176)"><path d="M0 58 V14 Q0 0 14 0 Q28 0 28 14 V58Z M30 58 V14 Q30 0 44 0 Q58 0 58 14 V58Z" fill="#efe6cf" ${cs()}/><path d="M7 18 h14 M7 27 h14 M7 36 h14 M7 45 h10 M37 18 h14 M37 27 h14 M37 36 h14 M37 45 h10" stroke="#b3a27a" stroke-width="2.4" stroke-linecap="round"/></g>`;
    case 'censer': return `<g><path d="M150 150 L150 196" ${cs(1.8)}/><path d="M138 206 Q150 224 162 206 Q160 196 150 196 Q140 196 138 206Z" fill="url(#gaGold)" ${cs()}/><path d="M150 192 q-8 -10 0 -18 q8 -8 0 -18 M158 188 q8 -10 2 -18" fill="none" stroke="#fffdf0" stroke-width="3.4" stroke-linecap="round" opacity=".9"/></g>`;
    case 'grapes': return `<g transform="translate(142 166)"><path d="M16 4 Q18 -8 28 -10" ${cs(3)} fill="none"/><path d="M16 4 Q-2 -6 -6 8 Q6 12 16 6Z" fill="#7f9a3a" ${cs(2)}/><g fill="#9b5a86" ${cs(2)}>${[[6, 14], [18, 12], [30, 14], [0, 26], [12, 26], [24, 26], [36, 26], [6, 38], [18, 38], [30, 38], [12, 50], [24, 50], [18, 61]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.4"/>`).join('')}</g></g>`;
    case 'horn': return `<g transform="translate(20 172)"><path d="M0 34 Q26 40 34 8 L48 0 Q50 44 8 48 Q-2 46 0 34Z" fill="#efd9a6" ${cs()}/><path d="M12 42 q4 -4 2 -8 M26 36 q0 -6 -4 -8" stroke="#b68f4e" stroke-width="2.4" fill="none"/></g>`;
    case 'barley': return `<g transform="translate(138 158)"><path d="M10 64 Q14 30 4 4 M18 64 Q18 28 18 -2 M26 64 Q24 30 34 4" stroke="#c79a2e" stroke-width="3" fill="none"/><g fill="#f1ca54" stroke="#c79a2e" stroke-width="1.6">${[[3, 2], [18, -6], [35, 2], [8, 16], [18, 10], [29, 16]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="11"/>`).join('')}</g><path d="M6 44 Q18 52 30 44 V52 Q18 60 6 52Z" fill="#e58ea1" ${cs(2)}/></g>`;
    case 'fire': return `<g transform="translate(14 172)"><path d="M0 62 h52 l-6 -18 h-40z" fill="#c4a76c" ${cs()}/><path d="M26 44 Q-2 34 12 10 Q16 20 22 18 Q18 0 32 -12 Q30 6 42 14 Q52 32 26 44Z" fill="#ef8a3a" ${cs()}/><path d="M26 42 Q14 34 22 22 Q26 28 30 22 Q38 34 26 42Z" fill="#ffe27a"/></g>`;
    case 'jars': return `<g ${cs()}><path d="M14 236 q-8 -26 6 -34 v-6 h14 v6 q14 8 6 34z" fill="#d99a5c"/><path d="M44 240 q-6 -20 5 -26 v-5 h11 v5 q11 6 5 26z" fill="#e8b57a"/></g><path d="M20 214 q7 4 14 0" stroke="#fff" stroke-width="2.4" fill="none" opacity=".6"/>`;
    case 'cymbals': return `<g ${cs()}><ellipse cx="46" cy="190" rx="11" ry="21" fill="url(#gaGold)" transform="rotate(-14 46 190)"/><ellipse cx="154" cy="190" rx="11" ry="21" fill="url(#gaGold)" transform="rotate(14 154 190)"/></g><path d="M22 168 l-9 -6 M18 186 h-11 M178 168 l9 -6 M182 186 h11" stroke="#fffdf0" stroke-width="4" stroke-linecap="round"/>`;
    case 'trowel': return `<g><g transform="rotate(20 152 190)"><path d="M144 138 L160 138 L152 176Z" fill="#dfe3d6" ${cs()}/><path d="M152 176 V184 H152" ${cs(3)}/><rect x="147" y="184" width="10" height="22" rx="4" fill="#a46b3f" ${cs()}/></g><g fill="#d9b782" ${cs(2)}><rect x="10" y="218" width="34" height="17"/><rect x="30" y="201" width="30" height="17"/></g></g>`;
    case 'coal': return `<g transform="translate(20 184)"><path d="M0 44 h44 l-5 -14 h-34z" fill="url(#gaGold)" ${cs()}/><g fill="#d94f3a" ${cs(2)}><circle cx="12" cy="26" r="7"/><circle cx="24" cy="22" r="8"/><circle cx="35" cy="27" r="6"/></g><path d="M18 8 q-5 -7 0 -13 M28 6 q5 -7 0 -13" stroke="#ffb45e" stroke-width="3.4" fill="none" stroke-linecap="round"/></g>`;
    case 'jar': return `<g transform="translate(16 178)"><path d="M8 58 Q-8 32 10 18 V8 H34 V18 Q52 32 36 58Z" fill="#c98f5c" ${cs()}/><path d="M22 18 l-5 13 9 7 -7 16" ${cs(2.4)} fill="none"/></g>`;
    case 'wheels': return `<g fill="none" ${cs(2)}><circle cx="36" cy="66" r="25" stroke="#c99a2e" stroke-width="6"/><circle cx="36" cy="66" r="12" stroke="#c99a2e" stroke-width="5"/><path d="M36 41 V91 M11 66 H61" stroke="#e9b53b" stroke-width="4"/><circle cx="166" cy="52" r="20" stroke="#c99a2e" stroke-width="5"/><circle cx="166" cy="52" r="9" stroke="#c99a2e" stroke-width="4"/><path d="M166 32 V72 M146 52 H186" stroke="#e9b53b" stroke-width="3.4"/></g>${[[36, 41], [61, 66], [36, 91], [11, 66], [166, 32], [186, 52], [166, 72], [146, 52]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="#fffdf0" ${cs(1.6)}/>`).join('')}`;
    case 'heart': return `<path d="M152 214 C120 190 126 160 152 176 C178 160 184 190 152 214Z" fill="#e4607a" ${cs()}/><path d="M136 184 q3 -8 10 -7" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" opacity=".7"/>`;
    case 'locust': return `<g transform="translate(18 196)"><path d="M4 26 Q22 4 48 18 L60 12 Q58 26 44 32 Q22 40 4 26Z" fill="#9db24a" ${cs()}/><path d="M18 22 Q34 6 52 20" fill="#c9d884" ${cs(2)}/><path d="M26 33 L16 12 L10 38 M38 33 L46 44" ${cs(2.4)} fill="none"/><circle cx="50" cy="19" r="2.6" fill="${CL}"/></g><g transform="translate(150 40) scale(.6)"><path d="M4 26 Q22 4 48 18 L60 12 Q58 26 44 32 Q22 40 4 26Z" fill="#9db24a" ${cs(3)}/><path d="M18 22 Q30 -10 54 6" fill="#dbe6a6" ${cs(3)}/></g>`;
    case 'plumb': return `<path d="M60 194 V218" ${cs(2.4)}/><path d="M53 218 H67 L60 240Z" fill="#8d8f86" ${cs()}/>`;
    case 'whale': return `<g transform="translate(0 168)"><path d="M-4 48 Q12 8 74 14 Q134 16 158 44 Q176 40 190 20 Q198 40 184 58 Q196 66 194 82 Q172 76 156 68 Q120 92 60 86 Q8 82 -4 48Z" fill="#6f9a82" ${cs()}/><path d="M2 62 Q50 84 112 76 Q60 94 20 78Z" fill="#dcebd2"/><circle cx="34" cy="46" r="4.6" fill="${CL}"/><circle cx="35.6" cy="44.4" r="1.6" fill="#fff"/><path d="M6 60 q22 10 40 4" ${cs(2.4)} fill="none"/></g>`;
    case 'stone': return `<g transform="translate(12 200)"><path d="M0 36 V10 L12 0 H58 L48 10 V36Z" fill="#e6cf9d" ${cs()}/><path d="M0 10 H48 V36 M48 10 L58 0" ${cs(2)} fill="none"/><path d="M14 20 h18 M14 27 h12" stroke="#b8985e" stroke-width="2.4" stroke-linecap="round"/></g>`;
    case 'menorah': return `<g transform="translate(148 142)" fill="none"><path d="M18 78 V20 M0 20 Q0 50 18 50 Q36 50 36 20 M8 20 Q8 40 18 40 Q28 40 28 20" stroke="${CL}" stroke-width="7" stroke-linecap="round"/><path d="M18 78 V20 M0 20 Q0 50 18 50 Q36 50 36 20 M8 20 Q8 40 18 40 Q28 40 28 20" stroke="#f0bf45" stroke-width="3.8" stroke-linecap="round"/><path d="M8 80 H28" stroke="${CL}" stroke-width="7" stroke-linecap="round"/><path d="M8 80 H28" stroke="#f0bf45" stroke-width="3.8" stroke-linecap="round"/>${[0, 8, 18, 28, 36].map((x) => `<path d="M${x} 15 q-4 -5 0 -12 q4 7 0 12z" fill="#ffb347" stroke="none"/>`).join('')}</g>`;
    case 'coins': return `<g ${cs(2)}><path d="M14 236 Q4 206 26 200 L22 190 H46 L42 200 Q64 206 54 236Z" fill="#b57a48"/><path d="M24 201 Q34 206 44 201" fill="none"/><g fill="url(#gaGold)"><ellipse cx="66" cy="234" rx="10" ry="5"/><ellipse cx="66" cy="228" rx="10" ry="5"/><ellipse cx="66" cy="222" rx="10" ry="5"/></g></g>`;
    case 'medic': return `<g transform="translate(12 194)"><path d="M12 12 Q12 0 27 0 Q42 0 42 12" fill="none" ${cs(3)}/><rect y="12" width="54" height="32" rx="7" fill="#c98f5c" ${cs()}/><path d="M27 20 V36 M19 28 H35" stroke="#fffdf0" stroke-width="5" stroke-linecap="round"/></g>`;
    case 'waterjar': return `<g transform="translate(140 172)"><path d="M8 56 Q-10 30 10 16 V6 H32 V16 Q52 30 34 56Z" fill="#dda06a" ${cs()}/><path d="M32 12 q14 2 8 18" fill="none" ${cs(3)}/><path d="M6 32 q15 7 30 0" stroke="#fff3cf" stroke-width="3" fill="none"/></g><path d="M130 214 q-6 -8 0 -14 q6 6 0 14z M124 226 q-5 -6 0 -11 q5 5 0 11z" fill="#a5cfa8" ${cs(1.6)}/>`;
    case 'tongue': return `<path d="M100 26 Q78 18 88 -2 Q92 6 97 4 Q94 -10 106 -20 Q104 -4 114 2 Q122 18 100 26Z" transform="translate(0 14) scale(1 .9)" fill="#ef8a3a" ${cs(2)}/><path d="M100 34 Q91 28 97 18 Q100 23 103 18 Q109 28 100 34Z" fill="#ffe27a"/>`;
    case 'needle': return `<g transform="translate(8 198)"><path d="M0 38 Q14 10 44 14 L66 24 Q60 42 34 42Z" fill="#e58ea1" ${cs()}/><path d="M12 32 l8 -4 M26 28 l8 -4 M40 25 l8 -2" stroke="#fffdf0" stroke-width="3" stroke-linecap="round"/></g><path d="M150 206 L164 166" ${cs(3)}/><path d="M164 166 q14 8 2 26 q-10 14 2 24" fill="none" stroke="#b0677f" stroke-width="2.4"/>`;
    case 'claypot': return `<g transform="translate(14 184)"><path d="M4 52 Q-6 26 8 14 H42 Q56 26 46 52Z" fill="#b5764a" ${cs()}/><path d="M10 14 Q25 -14 40 14Z" fill="#ffe27a" ${cs(2)}/>${sparkle(25, 2, 9, '#fffdf0')}<path d="M10 30 l7 8 -4 9" ${cs(2)} fill="none"/></g>`;
    case 'fruit': return `<g transform="translate(10 196)"><path d="M0 18 H58 L50 42 H8Z" fill="#c98f5c" ${cs()}/><g ${cs(2)}><circle cx="14" cy="12" r="9" fill="#e4607a"/><circle cx="30" cy="8" r="10" fill="#f0a94a"/><circle cx="45" cy="13" r="8" fill="#9db24a"/></g><path d="M6 27 H52 M8 35 H50" stroke="#8f5c32" stroke-width="2"/></g>`;
    case 'cloth': return `<g ${cs(2.2)}><rect x="6" y="220" width="52" height="16" rx="7" fill="#8a4fb0"/><rect x="10" y="205" width="46" height="16" rx="7" fill="#b86a9e"/><rect x="14" y="190" width="40" height="16" rx="7" fill="#e58ea1"/></g><g fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.4"><circle cx="50" cy="228" r="3"/><circle cx="48" cy="213" r="3"/><circle cx="46" cy="198" r="3"/></g>`;
    case 'pray': return `<g fill="none" stroke="#fffdf0" stroke-width="4.5" stroke-linecap="round" opacity=".95"><path d="M62 176 l-11 -7 M56 194 h-13 M138 176 l11 -7 M144 194 h13"/></g>`;
    case 'bread': return `<g transform="translate(8 200)"><ellipse cx="26" cy="22" rx="27" ry="15" fill="#e2ac62" ${cs()}/><path d="M12 16 l7 9 M23 12 l7 11 M35 14 l6 9" stroke="#b67b36" stroke-width="2.6" stroke-linecap="round"/></g><g transform="translate(150 188)"><path d="M0 0 H26 Q26 22 13 24 Q0 22 0 0Z" fill="url(#gaGold)" ${cs()}/><path d="M3 5 H23" stroke="#9b3d5a" stroke-width="5"/><path d="M13 24 V40 M3 42 H23" ${cs(4)}/></g>`;
    case 'ark': return `<g transform="translate(4 40)"><path d="M0 30 Q30 46 62 30 L54 50 H8Z" fill="#b57a48" ${cs(2)}/><rect x="16" y="12" width="30" height="20" fill="#d9a56a" ${cs(2)}/><path d="M10 13 L31 0 L52 13Z" fill="#8f5c32" ${cs(2)}/><rect x="27" y="18" width="8" height="9" fill="#5a3a26"/></g>`;
    default: return '';
  }
}
/** 카드 한 장의 그림 */
function cardSvg(b) {
  const c = CARDS[b];
  const { beard, beardLong, veil, child, mood, ...look } = c.look;
  const full = { skin: 's1', hair: 'hair_short', hairColor: 'black', robe: 'robe_brown', ...look };
  const person = avatarSvg(full, { frame: false, size: 200, mood: mood || 'smile', extra: { beard, beardLong, veil } });
  const box = child ? 'x="17" y="42" width="166" height="207.5"' : 'x="0" y="0" width="200" height="250"';
  const inner = person.replace(/<svg [^>]*?viewBox="([^"]+)"[^>]*>/, `<svg ${box} viewBox="$1">`);
  const behind = ['whale', 'wheels', 'ark'].includes(c.p);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 250" role="img" aria-label="${c.n}">${GOLD_DEFS}${sceneArt(c.s)}${behind && c.p !== 'whale' ? propArt(c.p) : ''}${inner}${behind && c.p !== 'whale' ? '' : propArt(c.p)}</svg>`;
}

/* ---------- 모은 카드 ---------- */
const cardSeenKey = () => `sn-cards:${auth.user ? auth.user.email : ''}`;
const cardSeen = () => new Set(store.get(cardSeenKey(), []));
const markCardSeen = (b) => store.set(cardSeenKey(), [...cardSeen().add(b)]);
/** 읽은 장 모두: 일독표(서버) + 이 기기의 성경일독 기록 → Map(책 → Set(장)) */
function chaptersRead() {
  const out = new Map();
  const add = (b, c) => (out.get(b) || out.set(b, new Set()).get(b)).add(c);
  ((gameState && gameState.bible) || []).forEach((k) => add(...String(k).split(':').map(Number)));
  if (Y.schedule) for (const [d, line] of Object.entries(Y.schedule.days)) if (d <= lastReadable()) {
    const got = doneOf(d);
    if (got.length) line.split(',').forEach((k) => got.includes(k) && add(...k.split('.').map(Number)));
  }
  return out;
}
/** 책마다 { b, name, n 전체 장, k 읽은 장, got } */
function cardList() {
  const read = chaptersRead();
  return [...Y.books.values()].map((x) => {
    const k = [...(read.get(x.b) || [])].filter((c) => c >= 1 && c <= x.chapters).length;
    return { b: x.b, name: x.name, unit: x.b === 19 ? '편' : '장', n: x.chapters, k, got: k >= x.chapters };
  });
}
/** 오늘 읽는 책 가운데 카드가 가장 가까운 것 */
function nearCard(keys) {
  const books = new Set(keys.map((k) => Number(k.split('.')[0])));
  return cardList().filter((x) => books.has(x.b) && !x.got).sort((a, b) => a.n - a.k - (b.n - b.k))[0] || null;
}
const nearText = (x) => `${x.name} 카드까지 ${x.n - x.k}${x.unit} 남았어요`;

/* ---------- 카드 모양 ---------- */
function cardFace(b, cls = '') {
  const c = CARDS[b];
  const s = setOf(b);
  return h('span', { class: `bc-face ${cls}`, style: `--cc:${s[3]};--cb:${s[4]}` }, h('span', { class: 'bc-top' }, h('span', { text: Y.books.get(b).name }), h('span', { text: String(b) })), h('span', { class: 'bc-art' }, svgNode(cardSvg(b))), h('span', { class: 'bc-name' }, h('strong', { text: c.n }), h('span', { text: c.a })));
}
const cardBack = (b) => h('span', { class: 'bc-back', style: `--cc:${setOf(b)[3]}` }, svgNode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" aria-hidden="true"><g fill="none" stroke-width="4" stroke-linecap="round">' + Array.from({ length: 6 }, (_, i) => `<path d="M100 ${112 + i * 17}C84 ${100 + i * 17} 60 ${98 + i * 17} 38 ${104 + i * 17}M100 ${112 + i * 17}C116 ${100 + i * 17} 140 ${98 + i * 17} 162 ${104 + i * 17}"/>`).join('') + '</g></svg>'), h('b', { text: '말씀결' }));

function openCard(b) {
  const c = CARDS[b];
  markCardSeen(b);
  openSheet(
    `${Y.books.get(b).name} 카드`,
    h('div', { class: 'bc-big' }, cardFace(b)),
    h('p', { class: 'bc-d', text: c.d }),
    h('div', { class: 'bc-v' }, h('strong', { text: c.v[0] }), h('p', { text: c.v[1] })),
  );
}
/** 새 카드가 뒤집히는 장면. 단추를 누르면 끝나요 */
function cardScene(b, label = '카드첩에 넣기') {
  return new Promise((done) => {
    document.querySelector('.card-scene')?.remove();
    const end = () => {
      if (!wrap.isConnected) return;
      markCardSeen(b);
      wrap.remove();
      window.removeEventListener('hashchange', end);
      done();
    };
    const go = h('button', { type: 'button', class: 'btn primary big', onclick: end }, label);
    const c = CARDS[b];
    const wrap = h('div', { class: 'card-scene', role: 'dialog', 'aria-modal': 'true', 'aria-label': `${c.n} 카드를 받았어요` },
      h('div', { class: 'cs-in' }, h('div', { class: 'cs-stage' }, h('div', { class: 'cs-rays', 'aria-hidden': 'true' }), h('div', { class: 'cs-card' }, cardBack(b), cardFace(b))), h('div', { class: 'cs-text' }, h('h2', { text: `${Y.books.get(b).name} 끝까지 읽었어요` }), h('p', { text: `${c.n} 카드를 받았어요. ${c.d}` }), go)));
    document.body.append(wrap);
    window.addEventListener('hashchange', end);
    wrap.addEventListener('keydown', (e) => e.key === 'Escape' && end());
    go.focus({ preventScroll: true });
  });
}
/** 방금 다 읽어서 새로 생긴 카드를 차례로 보여 줍니다. before = 읽기 전의 카드 번호들 */
async function showNewCards(before, label) {
  if (!before) return 0;
  const fresh = cardList().filter((x) => x.got && !before.has(x.b));
  for (const x of fresh) await cardScene(x.b, label);
  return fresh.length;
}
/** 지금 가진 카드. 게임 기록을 아직 못 불러왔으면 null (견줄 수 없으니 카드 장면은 건너뛰고 카드첩에서 새 카드로 보여요) */
const cardsNow = () => (auth.user && !gameState ? null : new Set(cardList().filter((x) => x.got).map((x) => x.b)));

/** 말씀 게임 첫 화면의 카드 줄 */
function cardsMini() {
  if (!Y.books) return null;
  const list = cardList();
  const got = list.filter((x) => x.got);
  const seen = cardSeen();
  const fresh = got.filter((x) => !seen.has(x.b)).length;
  const near = list.filter((x) => !x.got && x.k).sort((a, b) => a.n - a.k - (b.n - b.k)).slice(0, 2);
  return h('section', { class: 'gm-card cards-mini' }, h('div', { class: 'cards-mini-t' }, h('h2', { text: '성경책 카드' }), h('p', { text: fresh ? `새 카드 ${fresh}장이 기다려요` : `66장 가운데 ${got.length}장 모았어요` }), near.map((x) => h('p', { class: 'meta', text: nearText(x) })), h('a', { class: `btn${fresh ? ' primary' : ''}`, href: '#/g/cards' }, fresh ? '새 카드 열기' : '카드첩 보기')), h('div', { class: 'cards-fan', 'aria-hidden': 'true' }, (got.length ? got.slice(-3) : [{ b: 1 }, { b: 19 }, { b: 43 }]).map((x) => (got.length && seen.has(x.b) ? cardFace(x.b) : cardBack(x.b)))));
}

/* ---------- 카드첩 ---------- */
function renderCards() {
  const list = cardList();
  const seen = cardSeen();
  const got = list.filter((x) => x.got).length;
  const near = list.filter((x) => !x.got && x.k).sort((a, b) => a.n - a.k - (b.n - b.k)).slice(0, 3);
  const one = (x) => {
    const c = CARDS[x.b];
    if (!x.got) return h('li', {}, h('button', { type: 'button', class: 'bc lock', 'aria-label': `${x.name} 카드, ${x.n}${x.unit} 가운데 ${x.k}${x.unit} 읽음`, onclick: () => toast(x.k ? nearText(x) : `${x.name} ${x.n}${x.unit}을 다 읽으면 열려요`, 2600) }, cardFace(x.b), h('span', { class: 'bc-need' }, h('strong', { text: x.name }), h('span', { text: `${x.k} / ${x.n}${x.unit}` }), h('i', {}, h('i', { style: `width:${Math.round((x.k / x.n) * 100)}%` })))));
    if (!seen.has(x.b)) return h('li', {}, h('button', { type: 'button', class: 'bc new', 'aria-label': `${x.name} 새 카드 열기`, onclick: async () => (await cardScene(x.b), renderAgain()) }, cardBack(x.b), h('em', { text: '새 카드' })));
    return h('li', {}, h('button', { type: 'button', class: 'bc', 'aria-label': `${x.name}, ${c.n} 카드 보기`, onclick: () => openCard(x.b) }, cardFace(x.b)));
  };
  const renderAgain = () => /^#\/g\/cards/.test(location.hash) && renderGame('cards');
  return h(
    'div',
    { class: 'cards' },
    h(
      'section',
      { class: 'gm-card cards-head' },
      h('h1', { text: '성경책 카드' }),
      h('p', { text: '성경 한 권을 끝까지 읽으면 그 책에서 만난 사람의 카드를 받아요.' }),
      h('p', { class: 'cards-n' }, h('b', { text: String(got) }), ` / 66장`),
      progressBar(got, 66, 'gm-bar-gold'),
      auth.user ? null : h('button', { type: 'button', class: 'btn', onclick: openAccountSheet }, '로그인하고 모으기'),
      near.length ? h('ul', { class: 'cards-near' }, near.map((x) => h('li', { text: nearText(x) }))) : null,
    ),
    CARD_SETS.map((s) => {
      const mine = list.filter((x) => x.b >= s[1] && x.b <= s[2]);
      const n = mine.filter((x) => x.got).length;
      return h('section', { class: `cards-set${n === mine.length ? ' full' : ''}` }, h('h2', {}, s[0], h('span', { text: n === mine.length ? '다 모았어요' : `${n} / ${mine.length}` })), h('ul', { class: 'cards-grid' }, mine.map(one)));
    }),
  );
}
