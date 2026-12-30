export type AgeRating = "6+" | "13+" | "16+" | "18+";
export type MediaStatusSlug =
  | "nen-tiep-tuc"
  | "dang-xem-ban-goc"
  | "da-xong-luu-tru"
  | "khong-tiep-tuc";

export interface MediaCatalogItem {
  title: string;
  genre: string;
  regionGroup: "Đông" | "Tây" | "Chưa rõ";
  country: string;
  style: string;
  accessLevel: "Trực tiếp" | "Một phần" | "Qua review / tóm tắt" | "Chưa ghi rõ";
  consumedFormat: string;
  originalFormat: string;
  excelNote: string;
  ageRating: AgeRating;
  statusSlug: MediaStatusSlug;
  decisionReason: string;
}

export const MEDIA_WORKSPACE = {
  name: "Nội dung tiếp cận",
  slug: "noi-dung-tiep-can",
  description:
    "Quản lý phim, truyện, sách, anime và các tác phẩm đã/đang tìm hiểu theo trục độ tuổi.",
  icon: "BookMarked",
  color: "#8b5cf6",
} as const;

export const MEDIA_LIST = {
  name: "Kho tác phẩm",
  slug: "kho-tac-pham",
  description:
    "118 tác phẩm phân loại theo độ tuổi phù hợp (6+ → 18+), thể loại, khu vực và quyết định tiếp tục.",
  defaultView: "table" as const,
} as const;

export const MEDIA_STATUSES = [
  {
    name: "Nên tiếp tục",
    slug: "nen-tiep-tuc",
    color: "#007aff",
    category: "in_progress" as const,
    isDefault: false,
    position: 0,
  },
  {
    name: "Đáng xem bản gốc",
    slug: "dang-xem-ban-goc",
    color: "#8b5cf6",
    category: "todo" as const,
    isDefault: false,
    position: 1,
  },
  {
    name: "Đã xong / Lưu trữ",
    slug: "da-xong-luu-tru",
    color: "#34c759",
    category: "done" as const,
    isDefault: true,
    position: 2,
  },
  {
    name: "Không tiếp tục",
    slug: "khong-tiep-tuc",
    color: "#8e8e93",
    category: "paused" as const,
    isDefault: false,
    position: 3,
  },
] as const;

export const MEDIA_GROUPS: Array<{
  ageRating: AgeRating;
  name: string;
  description: string;
  color: string;
  position: number;
}> = [
  {
    ageRating: "6+",
    name: "6+ · Thiếu nhi (Khởi đầu & Giải trí)",
    description: "Hoạt hình, đồng thoại, siêu nhân và giải trí nhẹ nhàng.",
    color: "#34c759",
    position: 0,
  },
  {
    ageRating: "13+",
    name: "13+ · Thiếu niên (Phiêu lưu & Trưởng thành)",
    description: "Shonen, siêu anh hùng, thần thoại, võ thuật và tuổi học trò.",
    color: "#007aff",
    position: 1,
  },
  {
    ageRating: "16+",
    name: "16+ · Thanh niên (Sử thi, Xã hội & Thế giới quan)",
    description: "Lịch sử, kiếm hiệp, tiên hiệp, văn học hiện thực, hài sâu sắc.",
    color: "#ff9500",
    position: 2,
  },
  {
    ageRating: "18+",
    name: "18+ · Trưởng thành (Triết lý, Tâm lý sâu & Hắc ám)",
    description: "Triết học, chính trị – tội phạm, sinh tồn và bi kịch chiều sâu.",
    color: "#af52de",
    position: 3,
  },
];

export const MEDIA_GENRES = [
  "Lịch sử – dã sử",
  "Thần thoại – thần ma",
  "Tiên hiệp – huyền huyễn",
  "Kiếm hiệp",
  "Triết lý – cổ học",
  "Tâm lý – xã hội",
  "Tội phạm – chính trị – phá án",
  "Thể thao – nghị lực",
  "Hành động – phiêu lưu",
  "Siêu anh hùng",
  "Tokusatsu (siêu nhân)",
  "Hài",
] as const;

export const MEDIA_COUNTRIES = [
  "Trung Quốc",
  "Việt Nam",
  "Nhật Bản",
  "Mỹ",
  "Hồng Kông",
  "Anh",
  "Pháp",
  "Hàn Quốc",
  "Ba Lan",
  "Chưa rõ",
] as const;

export const MEDIA_ACCESS_LEVELS = [
  "Trực tiếp",
  "Một phần",
  "Qua review / tóm tắt",
  "Chưa ghi rõ",
] as const;

export const MEDIA_REGION_GROUPS = ["Đông", "Tây", "Chưa rõ"] as const;

const RAW_MEDIA_ROWS: Array<
  [
    string,
    string,
    MediaCatalogItem["regionGroup"],
    string,
    string,
    MediaCatalogItem["accessLevel"],
    string,
    string,
    string,
  ]
> = [
  ["Tam Quốc diễn nghĩa", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Sử thi, mưu lược, quân sự", "Trực tiếp", "Phim bản cũ và mới", "Tiểu thuyết cổ điển", ""],
  ["Hán Sở tranh hùng", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Tranh bá, mưu lược", "Trực tiếp", "Phim bản mới", "Lịch sử / diễn nghĩa", ""],
  ["Đông Chu liệt quốc", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Sử thi nhiều nước, mưu lược", "Trực tiếp", "Xem phim", "Tiểu thuyết cổ", "Xem xong không nhớ lắm"],
  ["Đại Tần đế quốc", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Chính sử, cải cách, chiến tranh", "Trực tiếp", "Xem phim", "Tiểu thuyết lịch sử", ""],
  ["Việt Vương Câu Tiễn", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Nhẫn nhục phục quốc", "Trực tiếp", "Xem phim", "Sự kiện lịch sử", ""],
  ["Chu Nguyên Chương", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Tiểu sử đế vương", "Trực tiếp", "Xem phim", "Nhân vật lịch sử", ""],
  ["Thủy Hử", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Hảo hán, khởi nghĩa, nghĩa khí", "Trực tiếp", "Xem phim, nghe truyện", "Tiểu thuyết cổ điển", ""],
  ["Búp sen xanh", "Lịch sử – dã sử", "Đông", "Việt Nam", "Tiểu sử thời trẻ Bác Hồ", "Trực tiếp", "Đọc sách", "Tiểu thuyết", ""],
  ["Tây Du Ký", "Thần thoại – thần ma", "Đông", "Trung Quốc", "Phiêu lưu, Phật – Đạo, hài", "Trực tiếp", "Phim 1986, audio truyện", "Tiểu thuyết cổ điển", ""],
  ["Phong thần diễn nghĩa", "Thần thoại – thần ma", "Đông", "Trung Quốc", "Thần tiên, chiến trận", "Trực tiếp", "Video 2D, audio", "Tiểu thuyết cổ điển", ""],
  ["Bát Tiên", "Thần thoại – thần ma", "Đông", "Trung Quốc", "Dân gian cải biên, hài, kỳ ảo", "Trực tiếp", "Phim 3D bản mới", "Truyền thuyết dân gian", "Mình hiểu là bản Bát Tiên! (2026)"],
  ["Bạch Xà", "Thần thoại – thần ma", "Đông", "Trung Quốc", "Tình yêu người – yêu", "Trực tiếp", "Phim 3D, review", "Truyền thuyết dân gian", ""],
  ["Tiểu yêu quái ở núi Lãng Lãng", "Thần thoại – thần ma", "Đông", "Trung Quốc", "Hoạt hình thủy mặc, hài, đời thường", "Chưa ghi rõ", "", "Phim hoạt hình", "Ngoại truyện lấy cảm hứng từ Tây Du Ký"],
  ["Tiên Nghịch", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Tu tiên, nghịch thiên", "Trực tiếp", "Phim 3D, phim 2D, audio full", "Tiểu thuyết mạng", ""],
  ["Đấu Phá Thương Khung", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Huyền huyễn, trưởng thành, báo thù", "Trực tiếp", "Phim 3D, audio full", "Tiểu thuyết mạng", ""],
  ["Cổ Chân Nhân", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Hắc ám, phản diện làm chính", "Trực tiếp", "Hoạt hình 2D trên YouTube", "Tiểu thuyết mạng", ""],
  ["Thiên Long Bát Bộ", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, bi kịch thân phận", "Trực tiếp", "Xem phim", "Tiểu thuyết Kim Dung", ""],
  ["Thần Điêu Đại Hiệp", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, tình yêu", "Trực tiếp", "Xem phim", "Tiểu thuyết Kim Dung", ""],
  ["Ỷ Thiên Đồ Long Ký", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, tranh đoạt giang hồ", "Trực tiếp", "Xem phim", "Tiểu thuyết Kim Dung", ""],
  ["Tiếu Ngạo Giang Hồ", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, tự do, ngụy quân tử", "Trực tiếp", "Xem phim", "Tiểu thuyết Kim Dung", ""],
  ["Tiểu Lý Phi Đao", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp lãng tử, trinh thám", "Trực tiếp", "Xem phim", "Tiểu thuyết Cổ Long", ""],
  ["Đạo Đức Kinh", "Triết lý – cổ học", "Đông", "Trung Quốc", "Đạo gia, vô vi", "Một phần", "Mới nghe đoạn đầu", "Kinh điển triết học", ""],
  ["Cổ học tinh hoa", "Triết lý – cổ học", "Đông", "Trung Quốc", "Truyện ngắn đạo lý", "Trực tiếp", "Nghe audio full", "Sách tuyển dịch", "Người Việt biên soạn từ sách cổ Trung Hoa"],
  ["Đèn lồng đỏ treo cao", "Tâm lý – xã hội", "Đông", "Trung Quốc", "Bi kịch phụ nữ, lễ giáo phong kiến", "Trực tiếp", "Xem phim", "Tiểu thuyết chuyển thể", ""],
  ["Bá Vương biệt Cơ", "Tâm lý – xã hội", "Đông", "Trung Quốc", "Bi kịch nghệ sĩ, biến động thời đại", "Qua review / tóm tắt", "Xem review phim", "Tiểu thuyết chuyển thể", ""],
  ["Chạy án", "Tội phạm – chính trị – phá án", "Đông", "Việt Nam", "Hình sự, chống tham nhũng", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Sinh tử", "Tội phạm – chính trị – phá án", "Đông", "Việt Nam", "Chính luận, chống tham nhũng", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Người phán xử", "Tội phạm – chính trị – phá án", "Đông", "Việt Nam", "Thế giới ngầm, gia đình", "Trực tiếp", "Xem phim", "Phim truyền hình", "Làm lại từ phim Israel"],
  ["Ippo", "Thể thao – nghị lực", "Đông", "Nhật Bản", "Quyền anh, rèn luyện", "Qua review / tóm tắt", "Review phim", "Manga / anime", ""],
  ["Initial D", "Thể thao – nghị lực", "Đông", "Nhật Bản", "Đua xe đường đèo", "Qua review / tóm tắt", "Review phim", "Manga / anime", ""],
  ["GTO Onizuka", "Tâm lý – xã hội", "Đông", "Nhật Bản", "Học đường, hài, giáo dục", "Qua review / tóm tắt", "Review phim", "Manga / anime", ""],
  ["Dáng hình thanh âm", "Tâm lý – xã hội", "Đông", "Nhật Bản", "Học đường, chuộc lỗi", "Trực tiếp", "Xem phim", "Manga / anime", ""],
  ["Mộ đom đóm", "Tâm lý – xã hội", "Đông", "Nhật Bản", "Chiến tranh, bi thương", "Trực tiếp", "Xem phim", "Truyện ngắn chuyển thể", ""],
  ["Những cuộc phiêu lưu của JoJo", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Siêu năng lực, đấu trí", "Qua review / tóm tắt", "Review 6 phần đầu", "Manga / anime", ""],
  ["Code Geass", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Mecha, mưu lược, chính trị", "Qua review / tóm tắt", "Review phim", "Anime", ""],
  ["Thằng gù Nhà thờ Đức Bà", "Tâm lý – xã hội", "Tây", "Pháp", "Lãng mạn, bi kịch", "Qua review / tóm tắt", "Audio tóm tắt", "Tiểu thuyết Victor Hugo", ""],
  ["Những người khốn khổ", "Tâm lý – xã hội", "Tây", "Pháp", "Hiện thực – lãng mạn, nhân đạo", "Qua review / tóm tắt", "Audio tóm tắt", "Tiểu thuyết Victor Hugo", ""],
  ["Trại súc vật", "Tâm lý – xã hội", "Tây", "Anh", "Ngụ ngôn, châm biếm chính trị", "Trực tiếp", "Đọc sách, review truyện", "Tiểu thuyết George Orwell", ""],
  ["Green Book", "Tâm lý – xã hội", "Tây", "Mỹ", "Tình bạn, phân biệt chủng tộc", "Trực tiếp", "Xem phim, review", "Phim điện ảnh", ""],
  ["The Truman Show", "Tâm lý – xã hội", "Tây", "Mỹ", "Châm biếm truyền thông, giả tưởng", "Qua review / tóm tắt", "Review phim", "Phim điện ảnh", ""],
  ["Shameless", "Tâm lý – xã hội", "Tây", "Mỹ", "Gia đình nghèo, hài đen", "Qua review / tóm tắt", "Review phim full", "Phim truyền hình", "Tính theo bản Mỹ (còn có bản Anh)"],
  ["Breaking Bad", "Tội phạm – chính trị – phá án", "Tây", "Mỹ", "Tội phạm, sự tha hóa", "Qua review / tóm tắt", "Review phim", "Phim truyền hình", ""],
  ["Better Call Saul", "Tội phạm – chính trị – phá án", "Tây", "Mỹ", "Pháp lý, tội phạm, sự tha hóa", "Trực tiếp", "Review và xem phim", "Phim truyền hình", ""],
  ["The Mentalist", "Tội phạm – chính trị – phá án", "Tây", "Mỹ", "Phá án, tâm lý học", "Trực tiếp", "Review và xem phim", "Phim truyền hình", ""],
  ["Breaking the Limits", "Thể thao – nghị lực", "Tây", "Ba Lan", "Tiểu sử, vượt nghiện, ba môn phối hợp", "Trực tiếp", "Review và xem phim", "Phim điện ảnh", "Mình hiểu là phim Najlepszy (2017)"],
  ["AQ chính truyện", "Tâm lý – xã hội", "Đông", "Trung Quốc", "Hiện thực, trào phúng", "Trực tiếp", "Nghe truyện", "Truyện vừa của Lỗ Tấn", ""],
  ["Chúa tể những chiếc nhẫn", "Hành động – phiêu lưu", "Tây", "Anh", "Giả tưởng sử thi", "Trực tiếp", "Nghe truyện, review phim, xem phim", "Tiểu thuyết J.R.R. Tolkien", ""],
  ["Harry Potter", "Hành động – phiêu lưu", "Tây", "Anh", "Phép thuật, trưởng thành", "Trực tiếp", "Review phim, xem phim", "Tiểu thuyết J.K. Rowling", ""],
  ["Hunter Vampire", "Hành động – phiêu lưu", "Chưa rõ", "Chưa rõ", "Săn ma cà rồng", "Qua review / tóm tắt", "Review phim", "Chưa rõ", "Chưa xác định được là phim nào"],
  ["Để gió cuốn đi", "Tâm lý – xã hội", "Đông", "Việt Nam", "Tự truyện đời nghệ sĩ", "Qua review / tóm tắt", "Audio tóm tắt", "Tự truyện Ái Vân", "Nếu ý bạn là Cuốn theo chiều gió (Mỹ) thì báo mình sửa"],
  ["Lộc Đỉnh Ký", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, hài, quan trường", "Trực tiếp", "Xem phim, review phim", "Tiểu thuyết Kim Dung", ""],
  ["Sóng ở đáy sông", "Tâm lý – xã hội", "Đông", "Việt Nam", "Số phận, gia đình", "Trực tiếp", "Xem phim, review phim", "Tiểu thuyết Lê Lựu", ""],
  ["Đất và người", "Tâm lý – xã hội", "Đông", "Việt Nam", "Nông thôn, dòng họ", "Trực tiếp", "Xem phim, review phim", "Chuyển thể từ Mảnh đất lắm người nhiều ma", ""],
  ["Peter Pan và những tên cướp biển", "Hành động – phiêu lưu", "Tây", "Anh", "Thiếu nhi, kỳ ảo", "Trực tiếp", "Xem phim hoạt hình", "Truyện của J.M. Barrie", ""],
  ["Đấu sĩ LBX", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Robot mini đối chiến", "Trực tiếp", "Xem 3 phần, review phim", "Game / anime", ""],
  ["Ngự khí sư cuối cùng", "Hành động – phiêu lưu", "Tây", "Mỹ", "Giả tưởng đậm chất Á Đông", "Trực tiếp", "Xem full (cả phần Korra), review phim", "Phim hoạt hình", ""],
  ["Kung Fu Panda", "Hành động – phiêu lưu", "Tây", "Mỹ", "Võ thuật, hài, bối cảnh Trung Hoa", "Trực tiếp", "Xem full 4 phần, review phim", "Phim hoạt hình", ""],
  ["Avengers", "Siêu anh hùng", "Tây", "Mỹ", "Biệt đội siêu anh hùng", "Trực tiếp", "Xem full, review phim", "Comic Marvel", ""],
  ["Thor", "Siêu anh hùng", "Tây", "Mỹ", "Thần thoại Bắc Âu, hành động", "Trực tiếp", "Xem full 4 phần, review phim", "Comic Marvel", ""],
  ["Iron Man", "Siêu anh hùng", "Tây", "Mỹ", "Công nghệ, hành động", "Trực tiếp", "Xem full 3 phần, review phim", "Comic Marvel", ""],
  ["Invincible", "Siêu anh hùng", "Tây", "Mỹ", "Siêu anh hùng đen tối", "Qua review / tóm tắt", "Review comic 2D, trọn cốt truyện", "Comic Mỹ", ""],
  ["Vệ binh dải Ngân Hà", "Siêu anh hùng", "Tây", "Mỹ", "Vũ trụ, hài", "Trực tiếp", "Xem full, review phim", "Comic Marvel", ""],
  ["Bố già", "Tâm lý – xã hội", "Đông", "Việt Nam", "Gia đình, hài – cảm động", "Trực tiếp", "Xem phim, review phim", "Phim của Trấn Thành", ""],
  ["Kamen Rider Decade", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Hiệp sĩ mặt nạ, xuyên thế giới", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Kamen Rider Ryuki", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Hiệp sĩ mặt nạ, sinh tồn", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Kamen Rider OOO", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Hiệp sĩ mặt nạ, dục vọng", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Siêu nhân Thần Kiếm (Shinkenger)", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Super Sentai, samurai", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Siêu nhân Cuồng Phong (Hurricaneger)", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Super Sentai, ninja", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Siêu nhân Hải Tặc (Gokaiger)", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Super Sentai, hải tặc vũ trụ", "Trực tiếp", "Xem phim", "Phim truyền hình", ""],
  ["Bách Thú Quyền (Gekiranger)", "Tokusatsu (siêu nhân)", "Đông", "Nhật Bản", "Super Sentai, võ thuật", "Trực tiếp", "Xem phim", "Phim truyền hình", "Nếu ý bạn là Gaoranger thì báo mình sửa"],
  ["Naruto", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Ninja, tình bạn, trưởng thành", "Trực tiếp", "Xem phim, review phim full", "Manga / anime", ""],
  ["Doraemon", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Thiếu nhi, khoa học viễn tưởng", "Trực tiếp", "Xem rất nhiều, không nhớ số tập", "Manga / anime", ""],
  ["Cyberpunk", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Tương lai đen tối, công nghệ", "Trực tiếp", "Xem phim", "Anime, dựa trên game Ba Lan", "Mình hiểu là anime Cyberpunk: Edgerunners"],
  ["Mục Thần Ký", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Huyền huyễn, phá bỏ lệ cũ", "Một phần", "Đang xem dở", "Tiểu thuyết mạng", ""],
  ["Phàm Nhân Tu Tiên", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Tu tiên, thận trọng từng bước", "Một phần", "Đang xem dở", "Tiểu thuyết mạng", ""],
  ["Thôn Phệ Tinh Không", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Khoa huyễn, tu luyện, vũ trụ", "Chưa ghi rõ", "", "Tiểu thuyết mạng", ""],
  ["Tru Tiên", "Tiên hiệp – huyền huyễn", "Đông", "Trung Quốc", "Tiên hiệp, tình duyên, chính tà", "Trực tiếp", "Xem full", "Tiểu thuyết mạng", ""],
  ["Bích Huyết Kiếm", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, báo thù, thời loạn", "Trực tiếp", "Xem phim, review phim", "Tiểu thuyết Kim Dung", ""],
  ["Bảy viên ngọc rồng", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Võ thuật, chiến đấu, hài", "Trực tiếp", "Xem phim, review", "Manga / anime", ""],
  ["Đường Bá Hổ điểm Thu Hương", "Hài", "Đông", "Hồng Kông", "Hài cổ trang, tình cảm", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", ""],
  ["Đại thoại Tây Du", "Hài", "Đông", "Hồng Kông", "Hài, tình yêu, giả tưởng", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", "Bạn ghi là Tây du ký"],
  ["Thánh bài", "Hài", "Đông", "Hồng Kông", "Hài cờ bạc, siêu năng lực", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", "Bạn ghi là Thần bài"],
  ["Tuyệt đỉnh Kungfu", "Hài", "Đông", "Hồng Kông", "Hài võ thuật", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", ""],
  ["Lộc Đỉnh Ký (Châu Tinh Trì)", "Hài", "Đông", "Hồng Kông", "Hài cổ trang, võ hiệp", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", "Bản điện ảnh, khác bản phim bộ ở trên"],
  ["Quan xẩm lốc cốc", "Hài", "Đông", "Hồng Kông", "Hài công đường", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", ""],
  ["Vua hài kịch", "Hài", "Đông", "Hồng Kông", "Hài – cảm động, nghề diễn", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", ""],
  ["Thần ăn (Siêu đầu bếp)", "Hài", "Đông", "Hồng Kông", "Hài ẩm thực", "Trực tiếp", "Xem phim, review phim", "Phim Châu Tinh Trì", ""],
  ["Conan", "Tội phạm – chính trị – phá án", "Đông", "Nhật Bản", "Trinh thám", "Trực tiếp", "Đọc truyện tập ngắn", "Manga / anime", ""],
  ["Dế Mèn phiêu lưu ký", "Hành động – phiêu lưu", "Đông", "Việt Nam", "Thiếu nhi, đồng thoại", "Chưa ghi rõ", "", "Truyện của Tô Hoài", ""],
  ["Số đỏ", "Tâm lý – xã hội", "Đông", "Việt Nam", "Trào phúng xã hội", "Chưa ghi rõ", "", "Tiểu thuyết Vũ Trọng Phụng", ""],
  ["Truyện Nguyễn Nhật Ánh", "Tâm lý – xã hội", "Đông", "Việt Nam", "Tuổi học trò, tuổi thơ", "Chưa ghi rõ", "", "Truyện dài", "Gộp chung, chưa ghi tên cuốn"],
  ["Lão Hạc", "Tâm lý – xã hội", "Đông", "Việt Nam", "Hiện thực, người nông dân", "Chưa ghi rõ", "", "Truyện ngắn Nam Cao", ""],
  ["Chí Phèo", "Tâm lý – xã hội", "Đông", "Việt Nam", "Hiện thực, bi kịch tha hóa", "Chưa ghi rõ", "", "Truyện ngắn Nam Cao", ""],
  ["Đời thừa", "Tâm lý – xã hội", "Đông", "Việt Nam", "Hiện thực, bi kịch trí thức", "Chưa ghi rõ", "", "Truyện ngắn Nam Cao", ""],
  ["One Piece", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Hải tặc, đồng đội, phiêu lưu", "Trực tiếp", "Đọc truyện, xem phim", "Manga / anime", ""],
  ["Pokemon", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Thiếu nhi, thu phục thú", "Trực tiếp", "Xem phim", "Game / anime", ""],
  ["Binh pháp Tôn Tử", "Triết lý – cổ học", "Đông", "Trung Quốc", "Mưu lược, quân sự", "Trực tiếp", "Xem phim", "Binh thư cổ", ""],
  ["Người trong giang hồ", "Tội phạm – chính trị – phá án", "Đông", "Hồng Kông", "Xã hội đen, huynh đệ", "Trực tiếp", "Xem phim 6 phần", "Chuyển thể truyện tranh", ""],
  ["Monster", "Tội phạm – chính trị – phá án", "Đông", "Nhật Bản", "Trinh thám tâm lý", "Một phần", "Xem review phim, chưa hết", "Manga / anime", ""],
  ["Nhà tù Shawshank", "Tâm lý – xã hội", "Tây", "Mỹ", "Hy vọng, kiên trì", "Qua review / tóm tắt", "Xem review phim", "Truyện vừa Stephen King", ""],
  ["Ông già và biển cả", "Tâm lý – xã hội", "Tây", "Mỹ", "Nghị lực, con người và thiên nhiên", "Trực tiếp", "Xem truyện", "Truyện của Hemingway", ""],
  ["Ký sinh trùng", "Tâm lý – xã hội", "Đông", "Hàn Quốc", "Giàu nghèo, hài đen", "Trực tiếp", "Xem phim, review", "Phim điện ảnh", ""],
  ["Tắt đèn", "Tâm lý – xã hội", "Đông", "Việt Nam", "Hiện thực, người nông dân", "Trực tiếp", "Đọc truyện", "Tiểu thuyết Ngô Tất Tố", ""],
  ["Anh hùng xạ điêu", "Kiếm hiệp", "Đông", "Trung Quốc", "Võ hiệp, anh hùng dân tộc", "Trực tiếp", "Xem phim, review", "Tiểu thuyết Kim Dung", ""],
  ["Hoàn Châu cách cách", "Tâm lý – xã hội", "Đông", "Trung Quốc", "Cổ trang cung đình, tình cảm, hài", "Trực tiếp", "Xem phim, review", "Tiểu thuyết Quỳnh Dao", ""],
  ["Tể tướng Lưu gù", "Lịch sử – dã sử", "Đông", "Trung Quốc", "Quan trường, mưu trí, hài", "Trực tiếp", "Xem phim, review", "Phim truyền hình", ""],
  ["Diệp Vấn", "Hành động – phiêu lưu", "Đông", "Hồng Kông", "Võ thuật Vịnh Xuân", "Trực tiếp", "Xem phim, review", "Phim điện ảnh", ""],
  ["Hoàng Phi Hồng", "Hành động – phiêu lưu", "Đông", "Hồng Kông", "Võ thuật, nghĩa hiệp", "Trực tiếp", "Xem phim, review", "Phim điện ảnh", ""],
  ["Phim cương thi Lâm Chánh Anh", "Thần thoại – thần ma", "Đông", "Hồng Kông", "Kinh dị hài, đạo sĩ trừ tà", "Trực tiếp", "Xem phim, review", "Loạt phim điện ảnh", ""],
  ["Bleach", "Hành động – phiêu lưu", "Đông", "Nhật Bản", "Thần chết, kiếm thuật", "Qua review / tóm tắt", "Xem review phim", "Manga / anime", ""],
  ["Tom và Jerry", "Hài", "Tây", "Mỹ", "Hoạt hình rượt đuổi", "Trực tiếp", "Xem rất nhiều", "Phim hoạt hình", ""],
  ["Người Nhện", "Siêu anh hùng", "Tây", "Mỹ", "Siêu anh hùng, trưởng thành", "Trực tiếp", "Xem phim, review", "Comic Marvel", ""],
  ["Cướp biển vùng Caribbean", "Hành động – phiêu lưu", "Tây", "Mỹ", "Hải tặc, kỳ ảo", "Chưa ghi rõ", "Đã xem", "Phim điện ảnh", ""],
  ["Ma trận", "Hành động – phiêu lưu", "Tây", "Mỹ", "Khoa học viễn tưởng, triết lý", "Chưa ghi rõ", "Đã xem", "Phim điện ảnh", ""],
  ["Batman", "Siêu anh hùng", "Tây", "Mỹ", "Siêu anh hùng đen tối", "Chưa ghi rõ", "Đã xem", "Comic DC", ""],
  ["Van Helsing", "Hành động – phiêu lưu", "Tây", "Mỹ", "Săn quái vật, ma cà rồng", "Chưa ghi rõ", "Đã xem", "Phim điện ảnh", ""],
  ["Squid Game", "Tâm lý – xã hội", "Đông", "Hàn Quốc", "Sinh tồn, giai cấp", "Chưa ghi rõ", "Đã xem", "Phim truyền hình", ""],
  ["Zinba (Thần Phách)", "Hành động – phiêu lưu", "Đông", "Trung Quốc", "Thú chiến đấu, xuyên thế giới", "Chưa ghi rõ", "Đã xem", "Phim hoạt hình (2013)", ""],
];

const AGE_6_PLUS = new Set([
  "Doraemon",
  "Tom và Jerry",
  "Pokemon",
  "Dế Mèn phiêu lưu ký",
  "Peter Pan và những tên cướp biển",
  "Zinba (Thần Phách)",
  "Kung Fu Panda",
  "Tiểu yêu quái ở núi Lãng Lãng",
  "Siêu nhân Thần Kiếm (Shinkenger)",
  "Siêu nhân Cuồng Phong (Hurricaneger)",
  "Siêu nhân Hải Tặc (Gokaiger)",
  "Bách Thú Quyền (Gekiranger)",
]);

const AGE_13_PLUS = new Set([
  "Naruto",
  "One Piece",
  "Bảy viên ngọc rồng",
  "Conan",
  "Bleach",
  "Harry Potter",
  "Đấu sĩ LBX",
  "Kamen Rider Decade",
  "Kamen Rider Ryuki",
  "Kamen Rider OOO",
  "Ngự khí sư cuối cùng",
  "Truyện Nguyễn Nhật Ánh",
  "Búp sen xanh",
  "Ippo",
  "Initial D",
  "Cướp biển vùng Caribbean",
  "Van Helsing",
  "Avengers",
  "Thor",
  "Iron Man",
  "Vệ binh dải Ngân Hà",
  "Người Nhện",
  "Batman",
  "Bát Tiên",
  "Bạch Xà",
  "Phong thần diễn nghĩa",
  "Tây Du Ký",
  "Diệp Vấn",
  "Hoàng Phi Hồng",
  "Phim cương thi Lâm Chánh Anh",
  "Hoàn Châu cách cách",
]);

const AGE_18_PLUS = new Set([
  "Cổ Chân Nhân",
  "Đạo Đức Kinh",
  "Binh pháp Tôn Tử",
  "Trại súc vật",
  "Breaking Bad",
  "Better Call Saul",
  "Monster",
  "Cyberpunk",
  "Invincible",
  "Squid Game",
  "Ký sinh trùng",
  "Bá Vương biệt Cơ",
  "Đèn lồng đỏ treo cao",
  "Shameless",
  "Chạy án",
  "Sinh tử",
  "Người phán xử",
  "Người trong giang hồ",
]);

const STATUS_OVERRIDES: Record<
  string,
  { statusSlug: MediaStatusSlug; reason: string }
> = {
  "Đạo Đức Kinh": {
    statusSlug: "nen-tiep-tuc",
    reason: "Nghe tiếp từng chương ngắn, giá trị tư duy cao.",
  },
  Monster: {
    statusSlug: "nen-tiep-tuc",
    reason: "Trinh thám tâm lý xuất sắc, nên xem thẳng anime/manga thay vì review.",
  },
  "Phàm Nhân Tu Tiên": {
    statusSlug: "nen-tiep-tuc",
    reason: "Giữ 1 bộ tiên hiệp tiêu biểu đang xem dở để đỡ tốn thời gian.",
  },
  "The Truman Show": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Kiệt tác châm biếm truyền thông, đáng xem trọn bản gốc.",
  },
  "Nhà tù Shawshank": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Kinh điển về hy vọng và kiên trì, đáng xem bản gốc.",
  },
  "Breaking Bad": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Kịch bản tâm lý tội phạm đỉnh cao, đáng xem trực tiếp.",
  },
  "Bá Vương biệt Cơ": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Tác phẩm tâm lý – thời đại sâu sắc, đáng xem bản gốc.",
  },
  "Code Geass": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Mưu lược, chính trị và cái kết ấn tượng, đáng xem bản gốc.",
  },
  "Những người khốn khổ": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Tác phẩm nhân đạo kinh điển của Victor Hugo, nên đọc/xem sâu hơn.",
  },
  "Thằng gù Nhà thờ Đức Bà": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Bi kịch lãng mạn kinh điển, đáng đọc/xem bản gốc.",
  },
  "GTO Onizuka": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Hài giáo dục ý nghĩa, dễ xem và giàu năng lượng.",
  },
  "Để gió cuốn đi": {
    statusSlug: "dang-xem-ban-goc",
    reason: "Tự truyện giàu chiều sâu về đời nghệ sĩ, đáng đọc bản gốc.",
  },
  Shameless: {
    statusSlug: "khong-tiep-tuc",
    reason: "Quá dài và đã xem review full.",
  },
  Bleach: {
    statusSlug: "khong-tiep-tuc",
    reason: "Rất dài, đã xem review — tạm gác để ưu tiên việc chính.",
  },
  "Những cuộc phiêu lưu của JoJo": {
    statusSlug: "khong-tiep-tuc",
    reason: "Đã xem review 6 phần, cày lại rất tốn thời gian.",
  },
  "Hunter Vampire": {
    statusSlug: "khong-tiep-tuc",
    reason: "Chưa xác định rõ tên phim gốc.",
  },
  Invincible: {
    statusSlug: "khong-tiep-tuc",
    reason: "Đã xem review trọn cốt truyện 2D.",
  },
  "Mục Thần Ký": {
    statusSlug: "khong-tiep-tuc",
    reason: "Tạm gác vì đang theo Phàm Nhân Tu Tiên, chỉ giữ 1 bộ tiên hiệp.",
  },
  "Thôn Phệ Tinh Không": {
    statusSlug: "khong-tiep-tuc",
    reason: "Chưa bắt đầu và quá dài, tạm gác khi ưu tiên C# & Tiếng Anh.",
  },
};

function resolveAgeRating(title: string): AgeRating {
  if (AGE_6_PLUS.has(title)) return "6+";
  if (AGE_13_PLUS.has(title)) return "13+";
  if (AGE_18_PLUS.has(title)) return "18+";
  return "16+";
}

export const MEDIA_CATALOG_ITEMS: MediaCatalogItem[] = RAW_MEDIA_ROWS.map(
  ([
    title,
    genre,
    regionGroup,
    country,
    style,
    accessLevel,
    consumedFormat,
    originalFormat,
    excelNote,
  ]) => {
    const override = STATUS_OVERRIDES[title];
    const statusSlug: MediaStatusSlug = override?.statusSlug ?? "da-xong-luu-tru";
    const reasonParts: string[] = [];
    if (override?.reason) {
      reasonParts.push(override.reason);
    } else if (accessLevel === "Chưa ghi rõ") {
      reasonParts.push("Nên bổ sung hình thức tiếp cận thực tế.");
    }
    if (excelNote) {
      reasonParts.push(excelNote);
    }

    return {
      title,
      genre,
      regionGroup,
      country,
      style,
      accessLevel,
      consumedFormat,
      originalFormat,
      excelNote,
      ageRating: resolveAgeRating(title),
      statusSlug,
      decisionReason: reasonParts.join(" · "),
    };
  }
);
