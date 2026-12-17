/**
 * Ảnh MINH HỌA cho dữ liệu mẫu — tạo bằng AI (Canva), không có thương hiệu/logo.
 * Hàng tươi: mỗi món một ảnh. Hàng đóng gói: ảnh chung theo loại (vd. mọi loại sữa hộp nhỏ dùng "milk-small").
 * File: src/scripts/data/images/<key>.jpg. Ảnh nằm trong thư mục "catalog/" → website ghi "Ảnh minh họa".
 * Khi chủ cửa hàng tải ảnh chụp thật lên, ảnh đó thay thế ảnh minh họa.
 */
export const IMAGE_BY_SKU: Record<string, string> = {
  // Sữa
  'VNM-ST180-CD': 'milk-small', 'VNM-ST180-KD': 'milk-small', 'VNM-ST180-ID': 'milk-small',
  'TH-ST180-CD': 'milk-small', 'TH-ST180-ID': 'milk-small', 'DL-ST180': 'milk-small',
  'MILO-180': 'milk-small', 'OVAL-180': 'milk-small', 'FAMI-200': 'milk-small', 'VINASOY-200': 'milk-small',
  'VNM-SUBI-110': 'milk-small', 'NUTI-BOT-110': 'milk-small',
  'VNM-ST1L': 'milk-1l', 'TH-ST1L': 'milk-1l', 'VFRESH-1L': 'milk-1l',
  'VNM-SC100': 'yogurt-cup', 'VNM-SCND': 'yogurt-cup', 'TH-SC100': 'yogurt-cup',
  'PROBI-65': 'yogurt-drink', 'YAKULT-65': 'yogurt-drink',
  'ONGTHO-380': 'condensed-milk', 'NSPN-380': 'condensed-milk',
  'CBC-8M': 'cheese',
  // Nước giải khát
  'COCA-320': 'soda-can', 'PEPSI-320': 'soda-can', '7UP-320': 'soda-can', 'SPRITE-320': 'soda-can',
  'FANTA-320': 'soda-can', 'REDBULL-250': 'soda-can', 'NESCAFE-170': 'soda-can', 'BIRDY-170': 'soda-can', 'YEN-190': 'soda-can',
  'COCA-15L': 'soda-big', 'PEPSI-15L': 'soda-big',
  'STING-330': 'bottled-drink', 'NUMBER1-330': 'bottled-drink', 'WAKEUP-330': 'bottled-drink',
  'KHONGDO-455': 'bottled-drink', 'C2-455': 'bottled-drink', 'TEAPLUS-455': 'bottled-drink',
  'TWISTER-455': 'bottled-drink', 'REVIVE-500': 'bottled-drink', 'NUTRI-297': 'bottled-drink',
  'AQUA-500': 'water', 'LAVIE-500': 'water', 'LAVIE-15L': 'water', 'DASANI-500': 'water',
  // Bia
  'TIGER-330': 'beer-can', 'TIGERCRY-330': 'beer-can', 'HEINEKEN-330': 'beer-can', 'SGSPECIAL-330': 'beer-can',
  'SGLAGER-330': 'beer-can', '333-330': 'beer-can', 'LARUE-330': 'beer-can', 'BUD-330': 'beer-can', 'STRONGBOW-330': 'beer-can',
  'SOJU-360': 'soju',
  // Mì
  'HAOHAO-TCC': 'noodle-pack', 'HAOHAO-SATE': 'noodle-pack', 'OMACHI-BO': 'noodle-pack', 'OMACHI-SPA': 'noodle-pack',
  'KOKOMI-90': 'noodle-pack', '3MIEN-TOM': 'noodle-pack', 'GAUDO-TOM': 'noodle-pack', 'CUNGDINH-SUON': 'noodle-pack',
  'LAUTHAI-80': 'noodle-pack', 'VIFON-PHOBO': 'noodle-pack', 'DENHAT-PHO': 'noodle-pack', 'PHUHUONG-MIEN': 'noodle-pack',
  'GAUDO-CHAO': 'noodle-pack', 'INDOMIE-XAO': 'noodle-pack',
  'MODERN-LY': 'noodle-cup', 'NISSIN-CUP': 'noodle-cup',
  // Gạo, bột
  'GAO-ST25-5': 'rice-bag', 'GAO-LAI-5': 'rice-bag', 'GAO-TAM-2': 'rice-bag', 'NEP-1': 'rice-bag',
  'BOTMI-1': 'flour', 'BOTCHIEN-150': 'flour',
  'QUAKER-400': 'cereal', 'NESVITA-400': 'cereal',
  'BUN-SAFOCO': 'dry-noodle', 'HUTIEU-SAFOCO': 'dry-noodle',
  // Gia vị
  'NAMNGU-500': 'fish-sauce', 'CHINSU-NM500': 'fish-sauce', 'HANHPHUC-500': 'fish-sauce',
  'CHINSU-NT500': 'fish-sauce', 'MAGGI-NT700': 'fish-sauce', 'GIAM-500': 'fish-sauce',
  'KNORR-400': 'seasoning', 'AJINGON-400': 'seasoning', 'AJINOMOTO-400': 'seasoning', 'DUONG-BH1': 'seasoning',
  'MUOI-IOT': 'seasoning', 'HAICHAU-BC': 'seasoning',
  'TUONGOT-250': 'sauce', 'TUONGCA-250': 'sauce', 'AJIMAYO-260': 'sauce', 'MAGGI-DH350': 'sauce',
  'TIEU-50': 'spice-jar', 'SATE-100': 'spice-jar',
  'NEPTUNE-1L': 'oil', 'SIMPLY-1L': 'oil', 'TUONGAN-1L': 'oil', 'MEIZAN-1L': 'oil',
  // Bánh kẹo
  'OREO-133': 'cookies', 'COSY-MARIE': 'cookies', 'AFC-200': 'cookies', 'GERY-200': 'cookies',
  'CHOCOPIE-12': 'cakes', 'CHOCOPIE-2': 'cakes', 'CUSTAS-6': 'cakes', 'SOLITE-6': 'cakes',
  'ONEONE-150': 'crackers', 'RICHY-270': 'crackers',
  'OISHI-TOM': 'chips', 'LAYS-52': 'chips', 'POCA-54': 'chips', 'SWING-32': 'chips',
  'ALPEN-100': 'candy', 'MENTOS-38': 'candy', 'HALLS-28': 'candy', 'DYNAMITE-120': 'candy',
  'KITKAT-4F': 'chocolate', 'SNICKERS-51': 'chocolate',
  'HUONGDUONG-100': 'nuts', 'DAUPHONG-200': 'nuts', 'RONGBIEN-5': 'nuts',
  // Đồ hộp, chế biến
  '3COGAI-155': 'canned', 'PATE-HL150': 'canned', 'THITHOP-150': 'canned', 'CANGU-185': 'canned', 'BAPHOP-340': 'canned',
  'XUCXICH-VS175': 'sausage', 'XUCXICH-DUC': 'sausage', 'LAPXUONG-500': 'sausage', 'XXCP-500': 'sausage',
  'TRUNGCUT-HOP': 'eggs', 'TRUNGGA-10': 'eggs', 'TRUNGVIT-10': 'eggs',
  'DAUHU-300': 'tofu',
  'CHAGIO-500': 'dumplings', 'HACAO-500': 'dumplings', 'BANHBAO-6': 'dumplings', 'VIENCA-500': 'dumplings',
  'KEM-MERINO': 'icecream', 'KEM-CELANO': 'icecream',
  'CHAQUE-500': 'viet-ham', 'GIOLUA-500': 'viet-ham',
  // Tươi sống (mỗi món một ảnh)
  'THIT-BAROI': 'thit-ba-roi', 'THIT-NAC': 'thit-nac-vai', 'THIT-SUON': 'suon-non', 'THIT-BAM': 'thit-xay',
  'BO-THAN': 'bo-than', 'GA-DUI': 'dui-ga', 'CA-BASA': 'ca-basa', 'TOM-THE': 'tom-the',
  'RAU-MUONG': 'rau-muong', 'RAU-CAINGOT': 'cai-ngot', 'RAU-XALACH': 'xa-lach', 'CU-CACHUA': 'ca-chua',
  'CU-KHOAITAY': 'khoai-tay', 'CU-CAROT': 'ca-rot', 'CU-HANHTIM': 'hanh-tim', 'CU-TOI': 'toi', 'CU-HANHLA': 'hanh-la',
  'TC-CHUOI': 'chuoi', 'TC-CAMSANH': 'cam-sanh', 'TC-TAO': 'tao', 'TC-DUAHAU': 'dua-hau', 'TC-XOAI': 'xoai',
  'BM-SANDWICH': 'bm-sandwich', 'BM-HOACUC': 'bm-hoa-cuc', 'BM-NGOT': 'bm-ngot', 'BM-CHABONG': 'bm-cha-bong', 'BM-BONGLAN': 'bong-lan',
  // Hóa phẩm
  'OMO-800': 'detergent-powder',
  'OMO-NG27': 'detergent-liquid', 'ARIEL-NG2': 'detergent-liquid', 'DOWNY-15': 'detergent-liquid', 'COMFORT-16': 'detergent-liquid',
  'SUNLIGHT-TUI': 'detergent-liquid',
  'SUNLIGHT-750': 'cleaning', 'MYHAO-750': 'cleaning', 'LAUSAN-1L': 'cleaning', 'VIM-880': 'cleaning', 'GIFT-LK': 'cleaning', 'JAVEL-1L': 'cleaning',
  'RAID-600': 'spray-trash', 'TUIRAC-3': 'spray-trash',
  // Chăm sóc cá nhân
  'CLEAR-630': 'shampoo', 'SUNSILK-320': 'shampoo', 'HS-625': 'shampoo', 'DOVE-GOI-325': 'shampoo', 'LIFEBUOY-ST': 'shampoo',
  'LIFEBUOY-XP': 'soap',
  'PS-230': 'toothpaste', 'COLGATE-225': 'toothpaste', 'CLOSEUP-230': 'toothpaste', 'BANCHAI-PS': 'toothpaste',
  'GILLETTE-2': 'razor-deo', 'NIVEA-LAN': 'razor-deo',
  'DIANA-8': 'pads', 'KOTEX-8': 'pads',
  'PULPPY-180': 'tissues', 'BLESSYOU-10': 'tissues', 'KHANUOT-100': 'tissues',
  'KHAUTRANG-5': 'masks',
  // Mẹ & bé
  'BOBBY-M-38': 'diapers', 'HUGGIES-L-36': 'diapers', 'DIELAC-900': 'formula',
  // Đồ dùng
  'PIN-AA2': 'household', 'PIN-AAA2': 'household', 'BATLUA': 'household', 'BONGDEN-9W': 'household',
  'MANGBOC-30': 'kitchen', 'GIAYBAC-5': 'kitchen', 'LYNHUA-50': 'kitchen', 'DUATRE-10': 'kitchen',
  'NUOCDA-2KG': 'ice',
};
