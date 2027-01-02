import { generateVoicing, parseChordSymbol } from './musicTheory';

export interface StoryStep {
  id: string;
  label: string;
  chordSymbol?: string;
  targetMidis: number[]; // Notes the learner needs to play on piano/MIDI
  melodyMidi?: number;   // Guide vocal melody note (for singing & pitch coach)
  lyric?: string;        // Karaoke-style lyric line for this bar/step
  hint?: string;         // Short coaching tip (fingering, inversion, pedal)
  beats: number;
}

export interface StoryStage {
  id: string;
  chapterId: number;
  order: number;
  title: string;
  subtitle: string;
  tip: string;
  tempo: number;
  hasVocals?: boolean;
  youtubeUrl?: string;
  isCustom?: boolean;
  steps: StoryStep[];
}

export interface StoryChapter {
  id: number;
  badge: string;
  title: string;
  description: string;
  stages: StoryStage[];
}

export interface StoryProgress {
  placementDone: boolean;
  recommendedChapter: number;
  stars: Record<string, number>; // stageId -> 1..3
  streakDays: number;
  lastStudyDate: string | null;
  unlockAll: boolean;
}

export const LEVEL_TEST_STEPS: {
  id: string;
  level: number;
  prompt: string;
  hint: string;
  targetMidis: number[];
}[] = [
  {
    id: 'lt-1',
    level: 1,
    prompt: '1단계 (기초): 가온 도(C4) 음을 눌러 보세요',
    hint: '검은 건반 2개 묶음 바로 왼쪽 흰 건반이 C입니다.',
    targetMidis: [60],
  },
  {
    id: 'lt-2',
    level: 2,
    prompt: '2단계 (코드): C 메이저 3화음(C – E – G)을 동시에 눌러 보세요',
    hint: '도(C4) · 미(E4) · 솔(G4) 세 음을 함께 누릅니다.',
    targetMidis: [60, 64, 67],
  },
  {
    id: 'lt-3',
    level: 3,
    prompt: '3단계 (발라드 7th): Cmaj7 (C – E – G – B) 코드를 눌러 보세요',
    hint: 'C 메이저에 시(B4)를 더해 따뜻한 발라드 울림을 만듭니다.',
    targetMidis: [60, 64, 67, 71],
  },
];

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 1,
    badge: 'CH. 1',
    title: '건반과 친해지기 (피아노 기초)',
    description: '가온 도(C4) 찾기부터 오른손 5음 멜로디, 왼손 베이스 4박자까지 차근차근 익힙니다.',
    stages: [
      {
        id: 'ch1-s1',
        chapterId: 1,
        order: 1,
        title: '가온 도(C4)와 도·레·미·파·솔',
        subtitle: '오른손 1~5번 손가락으로 5음 자리 익히기',
        tip: '엄지(1)를 C4에 두고 손가락을 나란히 1-2-3-4-5 순서로 눌러 보세요.',
        tempo: 76,
        steps: [
          { id: '1', label: '도 (C4)', targetMidis: [60], hint: '오른손 1번(엄지)', beats: 2 },
          { id: '2', label: '레 (D4)', targetMidis: [62], hint: '오른손 2번(검지)', beats: 2 },
          { id: '3', label: '미 (E4)', targetMidis: [64], hint: '오른손 3번(중지)', beats: 2 },
          { id: '4', label: '파 (F4)', targetMidis: [65], hint: '오른손 4번(약지)', beats: 2 },
          { id: '5', label: '솔 (G4)', targetMidis: [67], hint: '오른손 5번(새끼)', beats: 4 },
        ],
      },
      {
        id: 'ch1-s2',
        chapterId: 1,
        order: 2,
        title: '첫 번째 발라드 5음 멜로디',
        subtitle: '부드럽게 이어 치는 감성 멜로디',
        tip: '손목을 힘 빼고 다음 음을 누를 때 이전 음을 자연스럽게 놓아 주세요.',
        tempo: 78,
        steps: [
          { id: '1', label: '미 (E4)', targetMidis: [64], hint: '3번 손가락', beats: 2 },
          { id: '2', label: '솔 (G4)', targetMidis: [67], hint: '5번 손가락', beats: 2 },
          { id: '3', label: '파 (F4)', targetMidis: [65], hint: '4번 손가락', beats: 2 },
          { id: '4', label: '미 (E4)', targetMidis: [64], hint: '3번 손가락', beats: 2 },
          { id: '5', label: '레 (D4)', targetMidis: [62], hint: '2번 손가락', beats: 2 },
          { id: '6', label: '도 (C4)', targetMidis: [60], hint: '1번 손가락으로 마무리', beats: 4 },
        ],
      },
      {
        id: 'ch1-s3',
        chapterId: 1,
        order: 3,
        title: '왼손 베이스 4박자 밟기',
        subtitle: '반주의 기둥이 되는 왼손 루트(근음) 연주',
        tip: '왼손으로 C3 – A2 – F2 – G2 순서대로 묵직하게 한 마디씩 눌러 보세요.',
        tempo: 74,
        steps: [
          { id: '1', label: 'C 베이스', chordSymbol: 'C', targetMidis: [48], hint: '왼손 1번 C3', beats: 4 },
          { id: '2', label: 'A 베이스', chordSymbol: 'Am', targetMidis: [45], hint: '왼손 3번 A2', beats: 4 },
          { id: '3', label: 'F 베이스', chordSymbol: 'F', targetMidis: [41], hint: '왼손 5번 F2', beats: 4 },
          { id: '4', label: 'G 베이스', chordSymbol: 'G', targetMidis: [43], hint: '왼손 4번 G2', beats: 4 },
        ],
      },
    ],
  },
  {
    id: 2,
    badge: 'CH. 2',
    title: '코드의 탄생 (3화음 & 7화음)',
    description: '노래 반주의 핵심인 메이저·마이너 3화음, 자리바꿈(전위), 발라드 7th 코드를 익힙니다.',
    stages: [
      {
        id: 'ch2-s1',
        chapterId: 2,
        order: 1,
        title: '필수 4코드 (C – Am – F – G)',
        subtitle: '수백 곡의 팝·발라드를 치는 만능 4코드',
        tip: '오른손 1-3-5 손가락으로 세 음을 한 번에 포근하게 눌러 주세요.',
        tempo: 72,
        steps: [
          { id: '1', label: 'C', chordSymbol: 'C', targetMidis: [60, 64, 67], hint: '도·미·솔', beats: 4 },
          { id: '2', label: 'Am', chordSymbol: 'Am', targetMidis: [57, 60, 64], hint: '라·도·미', beats: 4 },
          { id: '3', label: 'F', chordSymbol: 'F', targetMidis: [53, 57, 60], hint: '파·라·도', beats: 4 },
          { id: '4', label: 'G', chordSymbol: 'G', targetMidis: [55, 59, 62], hint: '솔·시·레', beats: 4 },
        ],
      },
      {
        id: 'ch2-s2',
        chapterId: 2,
        order: 2,
        title: '자리바꿈(전위)으로 손 이동 줄이기',
        subtitle: '초보를 벗어나는 프로 반주자의 첫 번째 비밀',
        tip: '공통음(도·솔)을 그대로 두고 나머지 손가락만 한 칸씩 움직여 보세요.',
        tempo: 72,
        steps: [
          { id: '1', label: 'C (기본형)', chordSymbol: 'C', targetMidis: [60, 64, 67], hint: 'C4 – E4 – G4', beats: 4 },
          { id: '2', label: 'F/C (2전위)', chordSymbol: 'F', targetMidis: [60, 65, 69], hint: 'C4 유지! E→F, G→A만 이동', beats: 4 },
          { id: '3', label: 'G/B (1전위)', chordSymbol: 'G', targetMidis: [59, 62, 67], hint: 'B3 – D4 – G4', beats: 4 },
          { id: '4', label: 'C (기본형)', chordSymbol: 'C', targetMidis: [60, 64, 67], hint: '다시 C4 – E4 – G4로 부드럽게 해결', beats: 4 },
        ],
      },
      {
        id: 'ch2-s3',
        chapterId: 2,
        order: 3,
        title: '발라드 감성 7th 코드 (maj7 · m7 · 7)',
        subtitle: '3화음에 7음을 더해 세련된 발라드 사운드 만들기',
        tip: 'Cmaj7의 B, Dm7의 C, G7의 F가 발라드 특유의 아련한 색채를 만듭니다.',
        tempo: 70,
        steps: [
          { id: '1', label: 'Cmaj7', chordSymbol: 'Cmaj7', targetMidis: [60, 64, 67, 71], hint: 'C – E – G – B', beats: 4 },
          { id: '2', label: 'Am7', chordSymbol: 'Am7', targetMidis: [57, 60, 64, 67], hint: 'A – C – E – G', beats: 4 },
          { id: '3', label: 'Dm7', chordSymbol: 'Dm7', targetMidis: [62, 65, 69, 72], hint: 'D – F – A – C', beats: 4 },
          { id: '4', label: 'G7', chordSymbol: 'G7', targetMidis: [55, 59, 62, 65], hint: 'G – B – D – F', beats: 4 },
        ],
      },
    ],
  },
  {
    id: 3,
    badge: 'CH. 3',
    title: '발라드 반주 패턴 마스터',
    description: '양손을 합쳐 진짜 발라드 반주처럼 들리게 만드는 4비트, 8비트, 아르페지오 패턴을 연습합니다.',
    stages: [
      {
        id: 'ch3-s1',
        chapterId: 3,
        order: 1,
        title: '양손 합주 입문 (왼손 루트 + 오른손 코드)',
        subtitle: '왼손은 깊게, 오른손은 따뜻하게 받쳐 주기',
        tip: '왼손 근음과 오른손 3화음을 동시에 눌러 풍성한 발라드 울림을 느껴 보세요.',
        tempo: 68,
        steps: [
          { id: '1', label: 'C (양손)', chordSymbol: 'C', targetMidis: [48, 60, 64, 67], hint: 'LH C3 + RH C·E·G', beats: 4 },
          { id: '2', label: 'G/B (양손)', chordSymbol: 'G/B', targetMidis: [47, 59, 62, 67], hint: 'LH B2 + RH B·D·G', beats: 4 },
          { id: '3', label: 'Am7 (양손)', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], hint: 'LH A2 + RH C·E·G', beats: 4 },
          { id: '4', label: 'Fmaj7 (양손)', chordSymbol: 'Fmaj7', targetMidis: [41, 60, 64, 69], hint: 'LH F2 + RH C·E·A', beats: 4 },
        ],
      },
      {
        id: 'ch3-s2',
        chapterId: 3,
        order: 2,
        title: '발라드 아르페지오 (펼침 화음)',
        subtitle: '한 음씩 물결치듯 풀어 치는 1절 감성 반주',
        tip: '서스테인 페달을 밟고 아래 음부터 위 음으로 부드럽게 이어 쳐 보세요.',
        tempo: 72,
        steps: [
          { id: '1', label: 'C 펼침 (1)', chordSymbol: 'C', targetMidis: [48, 55, 64], hint: '도(C3) – 솔(G3) – 미(E4)', beats: 4 },
          { id: '2', label: 'F 펼침 (2)', chordSymbol: 'F', targetMidis: [41, 48, 57], hint: '파(F2) – 도(C3) – 라(A3)', beats: 4 },
          { id: '3', label: 'G 펼침 (3)', chordSymbol: 'G', targetMidis: [43, 50, 59], hint: '솔(G2) – 레(D3) – 시(B3)', beats: 4 },
          { id: '4', label: 'Cmaj9 마무리', chordSymbol: 'Cmaj7', targetMidis: [48, 55, 62, 64], hint: 'C3·G3·D4·E4 감성 엔딩', beats: 4 },
        ],
      },
    ],
  },
  {
    id: 4,
    badge: 'CH. 4',
    title: '인기 K-발라드 4대 핵심 공식',
    description: '최신 한국 인기 발라드에서 가장 많이 쓰이는 4대 코드 진행으로 만든 오리지널 연습곡을 완주합니다.',
    stages: [
      {
        id: 'ch4-s1',
        chapterId: 4,
        order: 1,
        title: '공식 ① 왕도 진행 — 〈별빛 아래서〉',
        subtitle: '4-5-3-6-2-5-1 (한국 발라드 후렴구 최다 빈출 진행)',
        tip: 'Fmaj7 → G7 → Em7 → Am7 → Dm7 → G7 → Cmaj7 흐름을 귀에 익혀 보세요.',
        tempo: 72,
        hasVocals: true,
        steps: [
          { id: '1', label: 'Fmaj7', chordSymbol: 'Fmaj7', targetMidis: [41, 57, 60, 64], melodyMidi: 69, lyric: '고요한 밤하늘 별빛 아래서', hint: 'IVmaj7 감성 시작', beats: 4 },
          { id: '2', label: 'G7', chordSymbol: 'G7', targetMidis: [43, 59, 62, 65], melodyMidi: 71, lyric: '네 이름을 조용히 불러 보아도', hint: 'V7 긴장감 고조', beats: 4 },
          { id: '3', label: 'Em7', chordSymbol: 'Em7', targetMidis: [40, 59, 62, 67], melodyMidi: 71, lyric: '바람결에 흩어져 멀어지지만', hint: 'iii7 부드러운 연결', beats: 4 },
          { id: '4', label: 'Am7', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], melodyMidi: 72, lyric: '내 마음은 아직 그 자리에 있어', hint: 'vi7 아련한 여운', beats: 4 },
          { id: '5', label: 'Dm7', chordSymbol: 'Dm7', targetMidis: [50, 60, 65, 69], melodyMidi: 69, lyric: '지나간 계절을 붙잡아 봐도', hint: 'ii7 해결 준비', beats: 4 },
          { id: '6', label: 'G7', chordSymbol: 'G7', targetMidis: [43, 59, 62, 65], melodyMidi: 67, lyric: '다시 돌아올 그날을 기다려', hint: 'V7 도미넌트', beats: 4 },
          { id: '7', label: 'Cmaj7', chordSymbol: 'Cmaj7', targetMidis: [48, 60, 64, 71], melodyMidi: 64, lyric: '우리의 노래가 멈추지 않게', hint: 'Imaj7 따뜻한 해결', beats: 4 },
        ],
      },
      {
        id: 'ch4-s2',
        chapterId: 4,
        order: 2,
        title: '공식 ② 캐논 발라드 — 〈늦은 밤 창가에서〉',
        subtitle: 'C – G/B – Am7 – Em7 – F – C/E – Dm7 – G7',
        tip: '왼손 베이스가 C → B → A → G → F → E → D → G로 순차 하행하는 것이 핵심입니다.',
        tempo: 70,
        hasVocals: true,
        steps: [
          { id: '1', label: 'C', chordSymbol: 'C', targetMidis: [48, 60, 64, 67], melodyMidi: 67, lyric: '늦은 밤 창가에 기대어 앉아', hint: '베이스 C3', beats: 4 },
          { id: '2', label: 'G/B', chordSymbol: 'G/B', targetMidis: [47, 59, 62, 67], melodyMidi: 67, lyric: '어제보다 조금 더 깊어진 숨결', hint: '베이스 B2 반음 하행', beats: 4 },
          { id: '3', label: 'Am7', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], melodyMidi: 64, lyric: '익숙한 멜로디가 흘러나오면', hint: '베이스 A2', beats: 4 },
          { id: '4', label: 'Em7', chordSymbol: 'Em7', targetMidis: [43, 59, 62, 67], melodyMidi: 64, lyric: '너와 걷던 골목이 떠올라', hint: '베이스 G2 (Em7/G)', beats: 4 },
          { id: '5', label: 'Fmaj7', chordSymbol: 'Fmaj7', targetMidis: [41, 60, 64, 69], melodyMidi: 65, lyric: '조금 서툴러도 괜찮다고 말하던', hint: '베이스 F2', beats: 4 },
          { id: '6', label: 'C/E', chordSymbol: 'C/E', targetMidis: [40, 60, 64, 67], melodyMidi: 64, lyric: '그 따뜻한 목소리가 들려와', hint: '베이스 E2', beats: 4 },
          { id: '7', label: 'Dm7', chordSymbol: 'Dm7', targetMidis: [50, 60, 65, 69], melodyMidi: 62, lyric: '오늘 밤도 피아노 앞에 앉아', hint: '베이스 D3', beats: 4 },
          { id: '8', label: 'G7sus4', chordSymbol: 'G7sus4', targetMidis: [43, 60, 62, 65], melodyMidi: 62, lyric: '너에게 닿기를 바라며 노래해', hint: 'G7sus4로 여운 남기기', beats: 4 },
        ],
      },
      {
        id: 'ch4-s3',
        chapterId: 4,
        order: 3,
        title: '공식 ③ 감성 하행 클리셰 — 〈계절의 끝에서〉',
        subtitle: 'Am – Am(maj7) – Am7 – Fmaj7 – Fm6 – C',
        tip: '마이너 코드 안의 한 음이 A → G# → G → F#로 반음씩 내려가는 깊은 발라드 테크닉입니다.',
        tempo: 66,
        hasVocals: true,
        steps: [
          { id: '1', label: 'Am', chordSymbol: 'Am', targetMidis: [45, 60, 64, 69], melodyMidi: 69, lyric: '계절의 끝에서 마주친 바람', hint: '탑 노트 A4', beats: 4 },
          { id: '2', label: 'Am(maj7)', chordSymbol: 'Am(maj7)', targetMidis: [45, 60, 64, 68], melodyMidi: 68, lyric: '차갑게 식어 버린 두 손 위로', hint: 'A4 → G#4 반음 하행', beats: 4 },
          { id: '3', label: 'Am7', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], melodyMidi: 67, lyric: '아무 말 못 하고 서 있던 시간', hint: 'G#4 → G4 반음 하행', beats: 4 },
          { id: '4', label: 'Fmaj7', chordSymbol: 'Fmaj7', targetMidis: [41, 60, 64, 69], melodyMidi: 69, lyric: '그래도 너와 함께한 날들이', hint: 'IVmaj7 전환', beats: 4 },
          { id: '5', label: 'Fm6', chordSymbol: 'Fm6', targetMidis: [41, 60, 62, 68], melodyMidi: 68, lyric: '내겐 가장 빛나던 순간이었어', hint: '서브도미넌트 마이너 Fm6 (눈물 버튼!)', beats: 4 },
          { id: '6', label: 'Cmaj7', chordSymbol: 'Cmaj7', targetMidis: [48, 60, 64, 71], melodyMidi: 67, lyric: '천천히 안녕을 건네 보네', hint: 'Imaj7 평온한 해결', beats: 4 },
        ],
      },
    ],
  },
  {
    id: 5,
    badge: 'CH. 5',
    title: '반주하며 노래하기 (보컬 통합)',
    description: '가사·코드 싱크, 내 음역대 키 이조, 선택형 마이크 음정 코치로 셀프 반주 보컬을 완성합니다.',
    stages: [
      {
        id: 'ch5-s1',
        chapterId: 5,
        order: 1,
        title: '보컬 & 피아노 싱크 챌린지 — 〈너의 하루〉',
        subtitle: '키 이조와 마이크 음정 코치를 켜고 한 곡 완창하기',
        tip: '먼저 멜로디 가이드를 켜고 노래를 익힌 뒤, 가이드를 끄고 내 반주만으로 불러 보세요!',
        tempo: 72,
        hasVocals: true,
        steps: [
          { id: '1', label: 'Cmaj7', chordSymbol: 'Cmaj7', targetMidis: [48, 60, 64, 71], melodyMidi: 64, lyric: '오늘 하루도 수고 많았어', hint: '편안하게 첫 음 E4 호흡', beats: 4 },
          { id: '2', label: 'Am7', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], melodyMidi: 67, lyric: '지친 어깨를 잠시 내려놔도 돼', hint: '오른손은 가볍게 받쳐 주기', beats: 4 },
          { id: '3', label: 'Fmaj7', chordSymbol: 'Fmaj7', targetMidis: [41, 60, 64, 69], melodyMidi: 69, lyric: '네가 걸어온 모든 발걸음이', hint: '클라이맥스로 조금씩 크게', beats: 4 },
          { id: '4', label: 'G7', chordSymbol: 'G7', targetMidis: [43, 59, 62, 65], melodyMidi: 67, lyric: '얼마나 소중한지 알고 있잖아', hint: 'G7에서 숨 고르기', beats: 4 },
          { id: '5', label: 'Em7', chordSymbol: 'Em7', targetMidis: [40, 59, 62, 67], melodyMidi: 71, lyric: '어두운 밤이 길게 느껴져도', hint: '고음 B4 부드럽게', beats: 4 },
          { id: '6', label: 'Am7', chordSymbol: 'Am7', targetMidis: [45, 60, 64, 67], melodyMidi: 72, lyric: '내일 아침은 다시 찾아올 테니', hint: 'C5 정점 감정 실어 부르기', beats: 4 },
          { id: '7', label: 'Dm7', chordSymbol: 'Dm7', targetMidis: [50, 60, 65, 69], melodyMidi: 65, lyric: '지금처럼만 내 곁에 머물러 줘', hint: '차분하게 내려오기', beats: 4 },
          { id: '8', label: 'Cmaj7', chordSymbol: 'Cmaj7', targetMidis: [48, 60, 64, 71], melodyMidi: 60, lyric: '고마워, 나의 노래가 되어 줘서', hint: '여운 있게 마무리', beats: 4 },
        ],
      },
    ],
  },
];

/** Extract YouTube video ID from standard, short, or embed URLs */
export function extractYoutubeId(url: string): string | null {
  if (!url || !url.trim()) return null;
  const s = url.trim();
  const m = s.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/
  );
  return m ? m[1] : null;
}

/**
 * Parse user-pasted lyrics+chords such as:
 * "[C] 오늘도 하루가 [G/B] 저물어 가네\n[Am7] 너의 이름을 [Fmaj7] 불러 본다"
 * into a playable StoryStage with piano voicings & karaoke lyrics.
 */
export function parseCustomBalladLyrics(
  input: string,
  title: string,
  tempo = 74,
  youtubeUrl?: string
): StoryStage {
  const steps: StoryStep[] = [];
  const regex = /\[([^\]]+)\]([^\[]*)/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(input)) !== null) {
    const rawChord = match[1].trim();
    const lyric = match[2].replace(/\s+/g, ' ').trim();
    const parsed = parseChordSymbol(rawChord);
    const root = parsed?.root ?? 0;
    const quality = parsed?.quality ?? 'maj';
    const rh = generateVoicing(root, quality, 'close', 4);
    const bass = 36 + root;

    steps.push({
      id: `custom-${idx++}`,
      label: rawChord,
      chordSymbol: rawChord,
      targetMidis: [bass, ...rh],
      melodyMidi: rh[rh.length - 1],
      lyric: lyric || rawChord,
      hint: `왼손 ${rawChord.charAt(0)} 베이스 + 오른손 ${rawChord}`,
      beats: 4,
    });
  }

  // Fallback if user entered plain pipe-separated chords without brackets
  if (steps.length === 0) {
    const tokens = input
      .split(/[|\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    tokens.forEach((tok, i) => {
      const parsed = parseChordSymbol(tok);
      if (parsed) {
        const rh = generateVoicing(parsed.root, parsed.quality, 'close', 4);
        steps.push({
          id: `custom-${i}`,
          label: tok,
          chordSymbol: tok,
          targetMidis: [36 + parsed.root, ...rh],
          melodyMidi: rh[rh.length - 1],
          lyric: tok,
          beats: 4,
        });
      }
    });
  }

  return {
    id: `custom-stage-${Date.now()}`,
    chapterId: 6,
    order: 1,
    title: title.trim() || '나만의 발라드',
    subtitle: youtubeUrl ? '커스텀 발라드 + YouTube MR 연동' : '내 코드·가사 커스텀 스테이지',
    tip: '원하는 키로 이조하고 멜로디 가이드나 YouTube 영상을 함께 틀며 반주+노래를 연습해 보세요.',
    tempo: Math.max(40, Math.min(200, tempo || 74)),
    hasVocals: true,
    youtubeUrl: youtubeUrl?.trim() || undefined,
    isCustom: true,
    steps,
  };
}
