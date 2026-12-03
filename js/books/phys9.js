// Content map of the grade 9 Physics & Chemistry book (Syria). Machine-readable on purpose:
// the Zidni chat tutor will later read lessons, page ranges and labs from here.
// Paths passed to import() are relative to this file.

export const MAXP = 105;

export const LESSONS = [
  { from: 1, to: 7, name: 'مقدمة الكتاب' },
  // Unit 1
  { from: 8, to: 17, name: 'الدرس الأول: الحقل المغناطيسي المتولّد عن التيارات الكهربائية' },
  { from: 18, to: 23, name: 'الدرس الثاني: تأثير الحقل المغناطيسي في التيار الكهربائي' },
  { from: 24, to: 29, name: 'الدرس الثالث: التحريض الكهرطيسي' },
  { from: 30, to: 31, name: 'أسئلة وحدة المغناطيسية' },
  { from: 32, to: 33, name: 'مشروع المحركات وأنواعها' },
  // Unit 2
  { from: 34, to: 35, name: 'الوحدة الثانية: الميكانيك والطاقة' },
  { from: 36, to: 43, name: 'الدرس الأول: عزم القوة' },
  { from: 44, to: 51, name: 'الدرس الثاني: عزم المزدوجة' },
  { from: 52, to: 61, name: 'الدرس الثالث: توازن جسم صلب' },
  { from: 62, to: 80, name: 'الدرس الرابع: الطاقة وتحولاتها' },
  { from: 81, to: 85, name: 'أسئلة وحدة الميكانيك والطاقة' },
  // Unit 3
  { from: 86, to: 87, name: 'الوحدة الثالثة: الأمواج والاهتزازات' },
  { from: 88, to: 91, name: 'الدرس الأول: الحركة الاهتزازية' },
  { from: 92, to: 103, name: 'الدرس الثاني: الأمواج وخصائصها' },
  { from: 104, to: 105, name: 'أسئلة وحدة الأمواج والاهتزازات' },
];

export const TOC = [
  ['الوحدة الأولى: الدرس الأول', [[8, 'بداية الدرس'], [9, 'تجربة أورستد'], [10, 'حقل سلك مستقيم'], [12, 'حقل ملف دائري'], [13, 'حقل الوشيعة'], [16, 'اختبر نفسك']]],
  ['الوحدة الأولى: الدرس الثاني', [[18, 'بداية الدرس'], [19, 'القوة الكهرطيسية'], [20, 'المحركات الكهربائية'], [21, 'دولاب بارلو'], [22, 'اختبر نفسك']]],
  ['الوحدة الأولى: الدرس الثالث', [[24, 'بداية الدرس'], [25, 'التدفق وتجربة فاراداي'], [26, 'قانون لنز'], [28, 'المولّد الكهربائي'], [29, 'اختبر نفسك']]],
  ['ختام الوحدة الأولى', [[30, 'أسئلة الوحدة'], [32, 'مشروع المحركات']]],
  ['الوحدة الثانية: عزم القوة', [[34, 'بداية الوحدة'], [36, 'بداية الدرس'], [38, 'العوامل التي يتوقف عليها عزم القوة'], [39, 'قانون عزم القوة'], [40, 'حالات انعدام عزم القوة'], [42, 'أختبر نفسي']]],
  ['الوحدة الثانية: عزم المزدوجة', [[44, 'بداية الدرس'], [45, 'تعريف المزدوجة'], [46, 'العوامل المؤثرة في عزم المزدوجة'], [47, 'قانون عزم المزدوجة'], [50, 'أختبر نفسي']]],
  ['الوحدة الثانية: توازن جسم صلب', [[52, 'بداية الدرس'], [53, 'مركز ثقل الجسم الصلب'], [55, 'شرطا توازن جسم صلب'], [58, 'أنواع توازن الجسم الصلب'], [60, 'أختبر نفسي']]],
  ['الوحدة الثانية: الطاقة وتحولاتها', [[62, 'بداية الدرس'], [63, 'الطاقة الحركية'], [67, 'الطاقة الكامنة الثقالية'], [70, 'الطاقة الكامنة المرونية'], [71, 'الطاقة الميكانيكية'], [73, 'أمثلة عن تحولات الطاقة'], [75, 'كفاءة الطاقة'], [76, 'الطاقات المتجددة وغير المتجددة'], [78, 'أختبر نفسي']]],
  ['ختام الوحدة الثانية', [[81, 'أسئلة الوحدة']]],
  ['الوحدة الثالثة: الحركة الاهتزازية', [[86, 'بداية الوحدة'], [88, 'بداية الدرس'], [89, 'الدور والتواتر'], [91, 'أختبر نفسي']]],
  ['الوحدة الثالثة: الأمواج وخصائصها', [[92, 'بداية الدرس'], [93, 'تعريف الموجة'], [94, 'الأمواج العرضية والطولية'], [96, 'الأمواج الميكانيكية والكهرطيسية'], [98, 'سرعة انتشار الأمواج'], [99, 'طول الموجة'], [102, 'أختبر نفسي']]],
  ['ختام الوحدة الثالثة', [[104, 'أسئلة الوحدة']]],
];

// page -> [labId, variant?, flag label?] opened from the page flag
export const PAGE_LAB = {
  9: ['wire', 'oersted', 'جرّب تجربة أورستد'], 10: ['wire', 'filings'], 11: ['wire'], 12: ['loop'], 13: ['sol'], 14: ['sol'], 15: ['sol'],
  19: ['laplace'], 20: ['motor'], 21: ['barlow'], 23: ['laplace'],
  25: ['induction'], 26: ['induction'], 27: ['induction'], 28: ['generator'],
  32: ['motor'], 33: ['motor'],
  // Unit 2 (finalised after the labs are built)
  37: ['torque', 'door', 'أجرّب الباب'], 38: ['torque', 'pulley', 'أجرّب البكرة'], 39: ['torque', 'door', 'الباب: a و b'],
  40: ['torque', 'wrench', 'تطبيق محلول'], 41: ['torque', 'axis', 'حالات انعدام العزم'], 43: ['torque', 'door'],
  45: ['couple', 'wheel', 'المزدوجة'], 46: ['couple', 'force', 'أجرّب: شدّة القوة'], 47: ['couple', 'arm', 'أجرّب: طول الذراع'],
  48: ['couple', 'table', 'أملأ الجدول'], 49: ['couple', 'solved', 'تطبيق محلول'], 51: ['couple', 'wheel'],
  53: ['gravity', 'plate', 'جرّب تجربة مركز الثقل'], 54: ['gravity', 'shapes', 'الأجسام المتناظرة'],
  55: ['equilibrium', 'disc', 'القرص والقوّتان'], 56: ['equilibrium', 'rope', 'لعبة شدّ الحبل'], 57: ['equilibrium', 'weights', 'القرص والأثقال'],
  58: ['equilibrium', 'kinds', 'جرّب أنواع التوازن'], 59: ['equilibrium', 'kinds'], 60: ['equilibrium', 'seesaw', 'أرجوحة التوازن'], 61: ['equilibrium', 'bar', 'الساق الأفقيّة AB'],
  64: ['kinetic', 'light', 'التجربة'], 65: ['kinetic', 'heavy', 'التجربة'], 66: ['kinetic', 'angle', 'النشاط'], 67: ['kinetic', 'solved', 'التطبيق المحلول'],
  68: ['potential', 'm1', 'التجربة'], 69: ['potential', 'h2', 'التجربة'], 70: ['potential', 'bow', 'القوس'],
  71: ['energy', 'fall', 'الطاقة الميكانيكية'], 72: ['energy', 'coaster', 'العربة'], 73: ['energy', 'swing', 'الأرجوحة'],
  // Unit 3
  88: ['pendulum', 'observe', 'لاحظ الحركة الاهتزازية'], 89: ['pendulum', 'experiment', 'جرّب قياس الدور والتواتر'], 90: ['pendulum', 'experiment'], 91: ['pendulum', 'experiment'],
  93: ['waves', 'rope', 'ولّد موجة في حبل'], 94: ['waves', 'water', 'ورقة على سطح الماء'], 95: ['waves', 'spring', 'الموجة الطولية في النابض'],
  96: ['sound', 'bell', 'جرّب الناقوس الزجاجي'], 97: ['sound', 'vacuum'], 98: ['sound', 'race', 'سرعة الصوت في الأوساط'],
  99: ['waves', 'wavelength', 'طول الموجة ربع دور بربع دور'], 100: ['waves', 'solved', 'التطبيق المحلول'],
  102: ['waves', 'solved'], 103: ['waves', 'wavelength'], 104: ['waves', 'transverse'], 105: ['waves', 'wavelength'],
};

// g = lesson group: labs of the same group share the mode switcher in the lab panel
export const LABS = {
  wire: { g: 1, load: () => import('../labs/wire.js') }, loop: { g: 1, load: () => import('../labs/loop.js') }, sol: { g: 1, load: () => import('../labs/sol.js') },
  laplace: { g: 2, load: () => import('../labs/laplace.js') }, motor: { g: 2, load: () => import('../labs/motor.js') }, barlow: { g: 2, load: () => import('../labs/barlow.js') },
  induction: { g: 3, load: () => import('../labs/induction.js') }, generator: { g: 3, load: () => import('../labs/generator.js') },
  torque: { g: 4, load: () => import('../labs/torque.js') }, couple: { g: 4, load: () => import('../labs/couple.js') },
  gravity: { g: 5, load: () => import('../labs/gravity.js') }, equilibrium: { g: 5, load: () => import('../labs/equilibrium.js') },
  kinetic: { g: 6, load: () => import('../labs/kinetic.js') }, potential: { g: 6, load: () => import('../labs/potential.js') }, energy: { g: 6, load: () => import('../labs/energy.js') },
  pendulum: { g: 7, load: () => import('../labs/pendulum.js') }, waves: { g: 7, load: () => import('../labs/waves.js') }, sound: { g: 7, load: () => import('../labs/sound.js') },
};

export const HINT_FILES = ['../hints/l1.js', '../hints/l2.js', '../hints/l3.js', '../hints/unit.js', '../hints/u2a.js', '../hints/u2b.js', '../hints/u3.js'];
export const POPUP_FILES = ['../popups/l1.js', '../popups/l23.js', '../popups/u2a.js', '../popups/u2b.js', '../popups/u3.js'];
export const loadAll = files => Promise.allSettled(files.map(p => import(p)));
