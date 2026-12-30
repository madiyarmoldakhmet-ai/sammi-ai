export type BuyCategorySlug =
  | 't-shirts'
  | 'shirts'
  | 'trousers'
  | 'jeans'
  | 'skirts'
  | 'dresses'
  | 'jackets'
  | 'coats'
  | 'hoodies';

export interface BuyCategory {
  slug: BuyCategorySlug;
  name: string;
  description: string;
  image: string;
}

export interface ProductAnglePhoto {
  url: string;
  label: string;
}

export interface ReviewItem {
  id: string;
  author: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface ReadyProduct {
  id: string;
  title: string;
  category: BuyCategorySlug;
  priceKzt: number;
  description: string;
  fabricComposition: string;
  fabricCare: string;
  manufacturerId: string;
  manufacturerName: string;
  manufacturerCity: string;
  sellerPhone?: string;
  kaspiPhone?: string;
  kaspiQrDataUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  sizes: StandardSize[];
  colors: { name: string; hex: string }[];
  photos: ProductAnglePhoto[];
  reviews: ReviewItem[];
  popular: boolean;
  inStock: boolean;
  stockCount: number;
  createdAt: string;
}

export type StandardSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export const STANDARD_SIZES: readonly StandardSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export interface CustomMeasurements {
  heightCm?: number;
  chestCm?: number;
  waistCm?: number;
  hipsCm?: number;
  shoulderWidthCm?: number;
  sleeveLengthCm?: number;
  garmentLengthCm?: number;
  inseamCm?: number;
}

export interface SizeSelection {
  mode: 'standard' | 'custom' | 'skipped';
  standardSize?: StandardSize;
  custom?: CustomMeasurements;
}

export type ColorFamilyId =
  | 'purple'
  | 'pink'
  | 'red'
  | 'burgundy'
  | 'terracotta'
  | 'yellow'
  | 'beige'
  | 'brown'
  | 'milk'
  | 'gray'
  | 'black'
  | 'emerald'
  | 'mint'
  | 'sky'
  | 'blue'
  | 'navy';

export type FabricMaterialType =
  | 'Хлопок'
  | 'Шерсть'
  | 'Деним'
  | 'Шёлк'
  | 'Лён'
  | 'Полиэстер'
  | 'Кашемир'
  | 'Вельвет'
  | 'Эко-кожа'
  | 'Твид';

export type PlacedDetailKind =
  | 'button_classic'
  | 'button_square'
  | 'button_diamond'
  | 'button_oval'
  | 'button_hex'
  | 'button_flower'
  | 'button_pearl'
  | 'button_gold'
  | 'button_wood'
  | 'button_heart'
  | 'toggle_horn'
  | 'snap_button'
  | 'bow_ribbon'
  | 'bow_butterfly'
  | 'bow_minimal'
  | 'bow_double'
  | 'bow_long_tails'
  | 'bow_pearl'
  | 'pocket_patch'
  | 'pocket_cargo'
  | 'pocket_welt'
  | 'pocket_zip'
  | 'pocket_heart'
  | 'zipper_silver'
  | 'belt_buckle'
  | 'stud_metal'
  | 'grommet_eyelet'
  | 'chain_accent'
  | 'safety_pin'
  | 'patch_sammi'
  | 'rhinestone_star'
  | 'flower_rosette'
  | 'ribbon_lace'
  | 'epaulette_strap';

export interface PlacedGarmentDetail {
  id: string;
  kind: PlacedDetailKind;
  label: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  scale: number;
  colorHex?: string;
}

export interface FabricItem {
  id: string;
  name: string;
  colorFamily: ColorFamilyId;
  colorFamilyLabel: string;
  shadeName: string;
  hex: string;
  secondaryHex: string;
  materialType: FabricMaterialType;
  composition: string;
  weightGsm: number;
  texturePattern: 'plain' | 'twill' | 'rib' | 'satin' | 'linen' | 'fleece' | 'boucle';
  priceDeltaKzt: number;
  notes: string;
  active: boolean;
}

export type CreateGarmentType =
  | 'tshirt'
  | 'hoodie'
  | 'shirt'
  | 'trousers'
  | 'jeans'
  | 'skirt'
  | 'dress'
  | 'jacket'
  | 'coat';

export type LaceZone = 'hem' | 'sleeves' | 'neckline';

export type GraphicPlacement =
  | 'none'
  | 'center_chest'
  | 'left_chest'
  | 'right_chest'
  | 'bottom_left'
  | 'bottom_right'
  | 'back_center';

export type GarmentCategoryId =
  | 'denim'
  | 'jeans'
  | 'trousers'
  | 'blazers_suits'
  | 'jackets_outerwear'
  | 'tshirts_tops'
  | 'shirts_blouses'
  | 'sweaters_knitwear'
  | 'hoodies_sweatshirts'
  | 'skirts'
  | 'dresses'
  | 'shorts'
  | 'jumpsuits'
  | 'sportswear'
  | 'undergarments'
  | 'swimwear'
  | 'traditional';

export type WaistRiseLevel = 'ultra_low' | 'low' | 'mid' | 'high' | 'ultra_high';

export type LegSilhouetteStyle =
  | 'super_skinny'
  | 'skinny'
  | 'slim'
  | 'straight'
  | 'tapered'
  | 'relaxed'
  | 'flare'
  | 'bell_bottom'
  | 'bootcut'
  | 'kick_flare'
  | 'wide'
  | 'extra_wide'
  | 'baggy'
  | 'barrel'
  | 'balloon'
  | 'jogger'
  | 'parachute'
  | 'culotte'
  | 'capri'
  | 'cropped_leg';

export type SkirtSilhouetteStyle =
  | 'pencil'
  | 'a_line'
  | 'circle'
  | 'pleated'
  | 'bubble'
  | 'tulip'
  | 'mermaid'
  | 'tiered'
  | 'wrap'
  | 'slit'
  | 'asymmetric'
  | 'high_low'
  | 'skort';

export type GarmentFormVariant =
  | 'standard'
  | 'shorts'
  | 'bermuda'
  | 'micro_shorts'
  | 'biker_shorts'
  | 'jumpsuit'
  | 'romper'
  | 'overalls'
  | 'catsuit'
  | 'bodysuit'
  | 'swimsuit'
  | 'vest'
  | 'corset'
  | 'bustier'
  | 'cardigan'
  | 'puffer'
  | 'quilted'
  | 'trench'
  | 'blazer'
  | 'tuxedo'
  | 'cape'
  | 'poncho'
  | 'shrug'
  | 'sports_bra'
  | 'leggings'
  | 'kimono'
  | 'abaya'
  | 'kaftan'
  | 'sari';

export type NecklineVariant =
  | 'crew'
  | 'v_neck'
  | 'scoop'
  | 'square'
  | 'boat'
  | 'turtleneck'
  | 'mock_neck'
  | 'off_shoulder'
  | 'one_shoulder'
  | 'halter'
  | 'strapless'
  | 'mandarin'
  | 'collarless'
  | 'tie_neck';

export type SleeveStyleVariant =
  | 'standard'
  | 'puff'
  | 'bishop'
  | 'bell'
  | 'one_sleeve'
  | 'cold_shoulder'
  | 'spaghetti'
  | 'tank'
  | 'racerback';

export type HemlineVariant =
  | 'standard'
  | 'split'
  | 'cuffed'
  | 'folded'
  | 'raw'
  | 'asymmetric'
  | 'high_low'
  | 'peplum'
  | 'ruffle'
  | 'smocked'
  | 'ruched'
  | 'draped'
  | 'wrap'
  | 'cut_out'
  | 'backless';

export type SurfaceFinishVariant =
  | 'standard'
  | 'distressed'
  | 'ripped'
  | 'patchwork'
  | 'pleated'
  | 'cable_knit'
  | 'ribbed'
  | 'quilted'
  | 'sequin'
  | 'mesh'
  | 'sheer'
  | 'lace'
  | 'double_breasted'
  | 'belted'
  | 'faux_fur'
  | 'shearling'
  | 'teddy'
  | 'embroidered';

export type ConstructiveElementGroupId =
  | 'collar'
  | 'sleeve'
  | 'cuff'
  | 'neckline'
  | 'pocket'
  | 'closure'
  | 'waistband'
  | 'hem'
  | 'slit'
  | 'decorative';

export interface GarmentConstructionSpecs {
  collarType?: string;
  sleeveType?: string;
  cuffType?: string;
  necklineType?: string;
  pocketType?: string;
  closureType?: string;
  waistbandType?: string;
  hemType?: string;
  slitType?: string;
  decorativeTypes?: string[];
}

export interface GarmentInsideSpecs {
  liningFabric?: 'none' | 'viscose' | 'silk_satin' | 'cotton_batiste' | 'fleece_warm' | 'contrast_custom';
  liningColorHex?: string;
  liningNotes?: string;
  innerPocket?: 'none' | 'chest_button' | 'chest_zip' | 'double_hidden';
  labelType?: 'sammi_standard' | 'custom_name' | 'care_side_only' | 'none';
  labelCustomText?: string;
  seamFinish?: 'french_luxury' | 'overlock_topstitch' | 'bias_bound';
}

export interface AtelierMaterialCatalogRequest {
  id: string;
  atelierId: string;
  atelierName: string;
  city: string;
  buyerContact: string;
  garmentTitle: string;
  note?: string;
  status: 'requested' | 'fulfilled';
  createdAt: string;
}

export interface CreateGarmentDetails {
  pockets: 'none' | 'patch' | 'welt' | 'kangaroo' | 'cargo';
  buttons: 'none' | 'minimal' | 'horn' | 'metal' | 'concealed';
  zipper: 'none' | 'front_full' | 'half_zip' | 'hidden_side';
  collar: 'crew' | 'classic' | 'stand' | 'lapel' | 'v_neck' | 'hood';
  sleeves: 'short' | 'long' | 'dropped' | 'sleeveless' | 'raglan';
  cuffs: 'none' | 'ribbed' | 'buttoned' | 'raw';
  hood: boolean;
  length: 'cropped' | 'regular' | 'elongated' | 'midi' | 'maxi';
  lengthAdjustCm?: number; // Fine continuous adjustment in cm (-20 .. +20)
  waistRise?: WaistRiseLevel; // Посадка пояса (5 уровней: ultra_low .. ultra_high)
  legStyle?: LegSilhouetteStyle; // Силуэт штанин (skinny, straight, flare, bell_bottom, barrel, baggy, jogger, ...)
  fit: 'slim' | 'regular' | 'relaxed' | 'oversized';
  /** Matched catalog style ID & canonical English fashion name for 3D + Cloudflare FLUX */
  styleId?: string;
  styleName?: string;
  styleCategory?: GarmentCategoryId;
  garmentForm?: GarmentFormVariant;
  skirtSilhouette?: SkirtSilhouetteStyle;
  neckline?: NecklineVariant;
  /** Inside / lining / hidden pocket / label / seam finish specifications for atelier Tech Pack */
  insideSpecs?: GarmentInsideSpecs;
  sleeveStyle?: SleeveStyleVariant;
  hemline?: HemlineVariant;
  surfaceFinish?: SurfaceFinishVariant;
  belted?: boolean;
  doubleBreasted?: boolean;
  /** Section 18: orthogonal 10-group constructive elements database (223 elements) */
  construction?: GarmentConstructionSpecs;
  printText: string;
  /** Placement of user-uploaded artwork / photo print directly on the 3D garment texture */
  graphicPlacement?: GraphicPlacement;
  /** Concise English description of the uploaded artwork for AI studio rendering (e.g. "cute sitting kitten") */
  graphicDescription?: string;
  pattern:
    | 'solid'
    | 'minimal_stripe'
    | 'geometric'
    | 'monogram'
    | 'rhinestones'
    | 'floral'
    | 'plaid'
    | 'polka_dot'
    | 'leopard';
  /** Delicate scalloped lace placement zones: bottom hem, sleeve cuffs, collarbone neckline */
  laceZones?: LaceZone[];
}

export interface CustomDesignProject {
  id: string;
  title: string;
  garmentType: CreateGarmentType;
  prompt: string;
  aiSummary: string;
  aiStyleNotes: string[];
  fabricId: string;
  details: CreateGarmentDetails;
  placedDetails?: PlacedGarmentDetail[];
  sizing: SizeSelection;
  authorAge?: number;
  referenceImageUrl?: string | null;
  previewImageUrl?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type OrderLifecycleStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'sent_to_production'
  | 'in_production'
  | 'ready'
  | 'shipped'
  | 'delivered';

export const ORDER_LIFECYCLE_STEPS: readonly {
  key: OrderLifecycleStatus;
  label: string;
  shortLabel: string;
}[] = [
  { key: 'pending_confirmation', label: 'Ожидает подтверждения', shortLabel: 'Ожидает' },
  { key: 'confirmed', label: 'Подтверждён', shortLabel: 'Принят' },
  { key: 'sent_to_production', label: 'Передан в производство', shortLabel: 'В работу' },
  { key: 'in_production', label: 'Изготавливается', shortLabel: 'Шьётся' },
  { key: 'ready', label: 'Готов', shortLabel: 'Готов' },
  { key: 'shipped', label: 'Передан в доставку', shortLabel: 'В доставке' },
  { key: 'delivered', label: 'Доставлен', shortLabel: 'Доставлен' },
];

export type PaymentMethod = 'kaspi_qr' | 'kaspi_pay' | 'card' | 'invoice';
export type PaymentStatus = 'unpaid' | 'pending' | 'pending_verification' | 'paid' | 'refunded';

export interface PaymentTransaction {
  id: string;
  orderId: string;
  orderNumber: string;
  provider: PaymentMethod;
  amountKzt: number;
  status: PaymentStatus;
  reference: string;
  kaspiRecipient?: string;
  createdAt: string;
}

export interface GuestCartItem {
  key: string;
  productId: string;
  title: string;
  size: StandardSize;
  color: string;
  priceKzt: number;
  quantity: number;
  photo: string;
  manufacturerName: string;
  manufacturerId: string;
  kaspiPhone?: string;
  kaspiQrDataUrl?: string;
}

export interface DeliveryAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  streetAddress: string;
  notes?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  publicOrderCode?: string; // e.g. A-864, AA-12
  qrToken?: string; // cryptographic token for /order/:qrToken
  orderType: 'ready_made' | 'custom_design';
  isGuestOrder: boolean;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  authorAge?: number;
  parentName?: string;
  parentPhone?: string;
  parentConsentConfirmed?: boolean;
  deliveryMode?: 'delivery' | 'pickup';
  deliveryCity: string;
  deliveryAddress: string;
  deliveryNotes?: string;
  atelierId: string;
  atelierName: string;
  kaspiPhone?: string;
  kaspiQrDataUrl?: string;
  items?: {
    productId: string;
    title: string;
    size: string;
    color: string;
    priceKzt: number;
    quantity: number;
    photo: string;
  }[];
  customDesign?: {
    projectId: string;
    title: string;
    garmentType: CreateGarmentType;
    prompt: string;
    fabricName: string;
    fabricShade: string;
    fabricHex: string;
    fabricComposition: string;
    fabricMaterialType: FabricMaterialType;
    details: CreateGarmentDetails;
    placedDetails?: PlacedGarmentDetail[];
    sizing: SizeSelection;
    referenceImageUrl?: string | null;
  };
  subtotalKzt: number;
  deliveryKzt: number;
  totalKzt: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: OrderLifecycleStatus;
  atelierDecision: 'pending' | 'accepted' | 'rejected';
  atelierRejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AtelierMaterialItem {
  id: string;
  name: string;
  category: 'fabric' | 'button' | 'zipper' | 'lace' | 'collar' | 'decor' | 'other';
  colorFamily?: ColorFamilyId;
  photoUrl?: string;
  description?: string;
  inStock: boolean;
}

export interface AtelierOrganization {
  id: string;
  partnerCode?: string;
  name: string;
  logoUrl?: string;
  type: 'atelier' | 'manufacturer' | 'designer';
  city: string;
  country: string;
  address?: string;
  description: string;
  specializations: CreateGarmentType[];
  turnaroundDays: string;
  baseTailoringKzt: number;
  reviews: ReviewItem[];
  completedOrders: number;
  portfolio: { title: string; image: string; category: string }[];
  videoUrl?: string;
  materials?: AtelierMaterialItem[];
  contactEmail: string;
  contactPhone: string;
  kaspiPhone?: string;
  kaspiQrDataUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  twoGisUrl?: string;
  placementPlan?: 'free' | 'paid' | 'subscription';
  verificationStatus: 'pending' | 'approved' | 'rejected';
  rejectionNote?: string;
}

export interface BrandStoreProfile {
  id: string;
  partnerCode: string;
  ownerContact: string;
  name: string;
  logoUrl?: string;
  coverUrl?: string;
  description: string;
  city: string;
  address?: string;
  contactPhone: string;
  contactEmail: string;
  kaspiPhone?: string;
  kaspiQrDataUrl?: string;
  instagramUrl?: string;
  tiktokUrl?: string;
  twoGisUrl?: string;
  videoUrl?: string;
  photos: string[];
  placementPlan: 'free' | 'paid' | 'subscription';
  status: 'active' | 'paused' | 'blocked';
  createdAt: string;
}

export interface StaffPermissions {
  canViewUsers: boolean;
  canManagePartners: boolean;
  canViewOrders: boolean;
  canViewTech: boolean;
  canViewGeneralStats: boolean;
}

export interface StaffMemberRecord {
  id: string;
  contact: string;
  name: string;
  roleTitle: string;
  permissions: StaffPermissions;
  status: 'active' | 'disabled';
  createdAt: string;
}

export interface CommissionRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  publicOrderCode?: string;
  partnerId: string;
  partnerName: string;
  orderTotalKzt: number;
  commissionRate: number;
  commissionKzt: number;
  partnerNetKzt: number;
  status: 'accrued' | 'paid' | 'reversed';
  createdAt: string;
  updatedAt: string;
}

export interface PlacementFeeRecord {
  id: string;
  partnerId: string;
  partnerName: string;
  plan: 'free' | 'paid' | 'subscription' | 'promo';
  amountKzt: number;
  status: 'pending' | 'paid';
  periodLabel: string;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorContact: string;
  action: string;
  targetId?: string;
  summary: string;
  createdAt: string;
}

export interface PlatformAnalyticsSummary {
  totalVisitors: number;
  onlineUsers: number;
  registeredUsers: number;
  savedProductsCount: number;
  savedDesignsCount: number;
  totalOrders: number;
  paidOrders: number;
  completedOrders: number;
}

export const SAMMI_OWNER_EMAIL = 'symbat11.05@icloud.com';

export interface PlatformUserSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'buyer' | 'seller' | 'atelier' | 'admin';
  city: string;
  status: 'active' | 'blocked';
  ordersCount: number;
  createdAt: string;
}

export interface RegisteredCreateUser {
  id: string;
  contact: string;
  nickname: string;
  hasSeenSizePrompt: boolean;
  createdAt: string;
}

export type TailoringOfferStatus = 'pending' | 'offered' | 'rejected' | 'selected' | 'closed';

export interface TailoringOfferRecord {
  atelierId: string;
  atelierName: string;
  atelierCity: string;
  status: TailoringOfferStatus;
  proposedPriceKzt?: number;
  proposedTurnaroundDays?: string;
  note?: string;
  rejectionReason?: string;
  respondedAt?: string;
}

export type TailoringRequestStatus =
  | 'sent'
  | 'awaiting_responses'
  | 'offers_received'
  | 'all_rejected'
  | 'confirmed'
  | 'cancelled';

export interface TailoringRequestRecord {
  id: string;
  requestNumber: string;
  buyerUserId: string;
  buyerName: string;
  buyerPhone: string;
  city: string;
  design: CustomDesignProject;
  fabricName: string;
  fabricShade: string;
  fabricHex: string;
  fabricComposition: string;
  fabricMaterialType: FabricMaterialType;
  status: TailoringRequestStatus;
  offers: TailoringOfferRecord[];
  selectedAtelierId?: string;
  confirmedOrderId?: string;
  createdAt: string;
  updatedAt: string;
}

export const TAILORING_9_STEPS = [
  { key: 'sent', label: 'Заявка отправлена' },
  { key: 'awaiting', label: 'Ожидается ответ' },
  { key: 'offers', label: 'Получены предложения' },
  { key: 'awaiting_confirm', label: 'Ожидается подтверждение' },
  { key: 'confirmed', label: 'Заказ подтверждён' },
  { key: 'in_production', label: 'В производстве' },
  { key: 'ready', label: 'Готов' },
  { key: 'delivery', label: 'Доставка / самовывоз' },
  { key: 'completed', label: 'Завершён' },
] as const;

export function getTailoringProgressStep(
  reqStatus: TailoringRequestStatus,
  orderStatus?: OrderLifecycleStatus,
): number {
  if (orderStatus) {
    switch (orderStatus) {
      case 'pending_confirmation':
        return 3;
      case 'confirmed':
      case 'sent_to_production':
        return 4;
      case 'in_production':
        return 5;
      case 'ready':
        return 6;
      case 'shipped':
        return 7;
      case 'delivered':
        return 8;
    }
  }
  switch (reqStatus) {
    case 'sent':
      return 0;
    case 'awaiting_responses':
      return 1;
    case 'offers_received':
      return 2;
    case 'confirmed':
      return 4;
    default:
      return 1;
  }
}

export function formatKzt(amount: number): string {
  if (!Number.isFinite(amount)) return '0 ₸';
  return `${new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(Math.round(amount))} ₸`;
}

export function averageRating(reviews: ReviewItem[]): number | null {
  if (reviews.length === 0) return null;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}
