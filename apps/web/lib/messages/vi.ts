export const vi = {
  language: "Ngôn ngữ",
  hero: {
    version: "Bản thử",
    content: "Bài mẫu",
    title: "Từ bài nhạc ra sheet piano",
    subtitle: "Xem sheet, nghe lại từng nốt, rồi tải PDF để tập.",
    open: "Xem bài mẫu",
    note: "Bản này chạy với bài mẫu. Link YouTube và file nhạc sẽ có ở bước sau.",
  },
  sheet: {
    heading: { first: "Xem và nghe sheet.", second: "Chỗ nào sai thì nghe ra ngay." },
    hint: "Bấm vào một nốt để nghe từ đó.",
    label: (title: string) => `Sheet của bài ${title}`,
  },
  samples: {
    label: "Bài mẫu",
    tabs: { song: "Bài hát", solo: "Piano độc tấu" },
    names: {
      song: { title: "Bài ca tạm biệt", composer: "Dân ca Scotland" },
      solo: { title: "Canon cung Rê trưởng", composer: "Johann Pachelbel" },
    },
  },
  formats: {
    label: "Kiểu sheet",
    tabs: { lead: "Giai điệu và hợp âm", piano: "Hai tay" },
  },
  player: {
    play: "Nghe sheet",
    pause: "Dừng",
    loading: "Đang tải…",
    position: "Vị trí trong bài",
    positionOf: (now: string, end: string) => `${now} trên ${end}`,
  },
  pdf: {
    download: "Tải PDF",
    making: "Đang tạo…",
  },
  errors: {
    sound: "Không tải được tiếng piano. Kiểm tra mạng rồi bấm lại.",
    pdf: "Không tạo được PDF. Bạn thử lại nhé.",
  },
  /** Reads: piano sound, name of the piano, by, its maker, license, name of the license. */
  credits: { sound: "Tiếng piano", by: "của", license: "giấy phép" },
};
