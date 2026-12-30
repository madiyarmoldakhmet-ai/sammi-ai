import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  callPlatformAction,
  fetchPlatformSnapshot,
  setSessionToken,
  type PlatformCloudSnapshot,
} from './platformApi';
import {
  BUY_CATEGORIES,
  CREATE_GARMENT_OPTIONS,
  SEED_ATELIERS,
  SEED_FABRICS,
  SEED_ORDERS,
  SEED_PAYMENTS,
  SEED_PRODUCTS,
  SEED_USERS,
} from './platformData';
import {
  SAMMI_OWNER_EMAIL,
  type AtelierMaterialCatalogRequest,
  type AtelierOrganization,
  type AuditLogEntry,
  type BrandStoreProfile,
  type BuyCategory,
  type BuyCategorySlug,
  type CommissionRecord,
  type CustomDesignProject,
  type CustomMeasurements,
  type DeliveryAddress,
  type FabricItem,
  type GuestCartItem,
  type OrderLifecycleStatus,
  type OrderRecord,
  type PaymentMethod,
  type PaymentStatus,
  type PaymentTransaction,
  type PlacementFeeRecord,
  type PlatformAnalyticsSummary,
  type PlatformUserSummary,
  type ReadyProduct,
  type RegisteredCreateUser,
  type StaffMemberRecord,
  type StaffPermissions,
  type StandardSize,
  type TailoringRequestRecord,
} from './types';

export interface BuyerProfileState {
  name: string;
  email: string;
  phone: string;
  city: string;
  gender?: 'female' | 'male';
  weightKg?: number;
  avatarUrl?: string;
  facePhotoUrl?: string;
  savedStandardSize: StandardSize;
  savedMeasurements: CustomMeasurements;
}

export interface PlatformStoreState {
  cloudConnected: boolean;
  cloudHydrated: boolean;
  categories: BuyCategory[];
  products: ReadyProduct[];
  fabrics: FabricItem[];
  ateliers: AtelierOrganization[];
  brands: BrandStoreProfile[];
  orders: OrderRecord[];
  payments: PaymentTransaction[];
  users: PlatformUserSummary[];
  commissions: CommissionRecord[];
  placementFees: PlacementFeeRecord[];
  staff: StaffMemberRecord[];
  auditLogs: AuditLogEntry[];
  analytics: PlatformAnalyticsSummary | null;
  cart: GuestCartItem[];
  favorites: string[];
  savedDesigns: CustomDesignProject[];
  tailoringRequests: TailoringRequestRecord[];
  materialCatalogRequests: AtelierMaterialCatalogRequest[];
  activeDesignToEdit: CustomDesignProject | null;
  addresses: DeliveryAddress[];
  buyerProfile: BuyerProfileState;
  registeredUser: RegisteredCreateUser | null;
  activeAtelierId: string;

  // Cloud sync & real PostgreSQL Auth
  applyCloudSnapshot: (snap: PlatformCloudSnapshot) => void;
  syncFromCloud: (guestOrderNumber?: string) => Promise<void>;
  authRegisterRemote: (args: {
    contact: string;
    password: string;
    nickname: string;
    gender?: 'female' | 'male';
    weightKg?: number;
    savedMeasurements?: CustomMeasurements;
  }) => Promise<void>;
  authLoginRemote: (args: { contact: string; password: string }) => Promise<void>;
  changePasswordRemote: (args: { currentPassword: string; newPassword: string }) => Promise<void>;
  setActiveDesignToEdit: (design: CustomDesignProject | null) => void;

  // Multi-Atelier Bidding (up to 3 ateliers, blind offers)
  createTailoringRequestRemote: (args: {
    city: string;
    buyerPhone: string;
    atelierIds: string[];
    design: CustomDesignProject;
    fabric: FabricItem;
  }) => Promise<TailoringRequestRecord>;
  atelierRespondRequestRemote: (args: {
    requestId: string;
    atelierId: string;
    decision: 'offer' | 'reject';
    proposedPriceKzt?: number;
    proposedTurnaroundDays?: string;
    note?: string;
    rejectionReason?: string;
  }) => Promise<void>;
  buyerSelectAtelierOfferRemote: (args: {
    requestId: string;
    atelierId: string;
    deliveryMode: 'delivery' | 'pickup';
    deliveryAddress?: string;
  }) => Promise<OrderRecord>;
  retryTailoringRequestRemote: (args: {
    requestId: string;
    atelierIds: string[];
  }) => Promise<TailoringRequestRecord>;

  // Brands, Staff, Commissions, Placement Fees, Privacy
  deletePersonalFaceRemote: () => Promise<void>;
  upsertBrandRemote: (brand: Partial<BrandStoreProfile> & { name: string }) => Promise<BrandStoreProfile>;
  adminSetBrandStatusRemote: (args: {
    brandId: string;
    status: 'active' | 'paused' | 'blocked';
    placementPlan?: 'free' | 'paid' | 'subscription';
  }) => Promise<void>;
  adminUpsertStaffRemote: (args: {
    contact: string;
    name: string;
    roleTitle: string;
    permissions: StaffPermissions;
  }) => Promise<void>;
  adminToggleStaffRemote: (staffId: string, status: 'active' | 'disabled') => Promise<void>;
  adminDeleteStaffRemote: (staffId: string) => Promise<void>;
  adminMarkCommissionPaidRemote: (commissionId: string) => Promise<void>;
  adminAddPlacementFeeRemote: (args: {
    partnerId: string;
    partnerName: string;
    plan: 'free' | 'paid' | 'subscription' | 'promo';
    amountKzt: number;
    status: 'pending' | 'paid';
    periodLabel: string;
  }) => Promise<void>;

  // Registration & first-entry sizing for CREATE (local fallback + cloud sync)
  registerCreateUser: (args: { contact: string; nickname: string }) => void;
  markSizePromptSeen: () => void;
  signOutCreateUser: () => void;

  // Cart actions (BUY)
  addToCart: (item: Omit<GuestCartItem, 'key'>) => void;
  updateCartQty: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;

  // Favorites
  toggleFavorite: (productId: string) => void;

  // Saved designs
  saveDesignProject: (project: CustomDesignProject) => void;
  deleteDesignProject: (projectId: string) => void;

  // Atelier material catalog requests
  requestAtelierMaterialCatalog: (args: {
    atelierId: string;
    atelierName: string;
    city: string;
    buyerContact: string;
    garmentTitle: string;
    note?: string;
  }) => AtelierMaterialCatalogRequest;
  fulfillAtelierMaterialCatalogRequest: (requestId: string) => void;

  // Buyer profile & addresses
  updateBuyerProfile: (patch: Partial<BuyerProfileState>) => void;
  saveMeasurements: (size: StandardSize, custom: CustomMeasurements) => void;
  addAddress: (addr: Omit<DeliveryAddress, 'id'>) => void;
  removeAddress: (id: string) => void;

  // Reviews (real user-submitted only)
  addProductReview: (productId: string, author: string, rating: number, comment: string) => void;
  addAtelierReview: (atelierId: string, author: string, rating: number, comment: string) => void;

  // Orders & Honest Kaspi Payment Confirmation
  createReadyMadeOrder: (args: {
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
    paymentMethod: PaymentMethod;
    isGuestOrder: boolean;
  }) => OrderRecord;

  createCustomDesignOrder: (args: {
    project: CustomDesignProject;
    fabric: FabricItem;
    atelier: AtelierOrganization;
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
    authorAge?: number;
    parentName?: string;
    parentPhone?: string;
    parentConsentConfirmed?: boolean;
    deliveryCity: string;
    deliveryAddress: string;
    deliveryNotes?: string;
    paymentMethod: PaymentMethod;
    isGuestOrder: boolean;
  }) => OrderRecord;

  markKaspiTransferSent: (orderId: string) => void;
  verifyPaymentReceived: (orderId: string) => void;

  // Atelier & Seller actions
  setActiveAtelierId: (atelierId: string) => void;
  registerAtelierApplication: (
    app: Omit<AtelierOrganization, 'id' | 'reviews' | 'completedOrders' | 'verificationStatus'>,
  ) => AtelierOrganization;
  updateAtelierProfile: (atelierId: string, patch: Partial<AtelierOrganization>) => void;
  sellerPublishProduct: (product: Omit<ReadyProduct, 'id' | 'createdAt' | 'reviews'>) => ReadyProduct;
  atelierDecideOrder: (orderId: string, decision: 'accepted' | 'rejected', reason?: string) => void;
  updateOrderFulfillmentStatus: (orderId: string, status: OrderLifecycleStatus) => void;

  // Admin actions
  adminVerifyAtelier: (atelierId: string, status: 'approved' | 'rejected', note?: string) => void;
  adminAddProduct: (product: Omit<ReadyProduct, 'id' | 'createdAt' | 'reviews'>) => void;
  adminDeleteProduct: (productId: string) => void;
  adminAddFabric: (fabric: Omit<FabricItem, 'id'>) => void;
  adminDeleteFabric: (fabricId: string) => void;
  adminAddCategory: (name: string, slug: BuyCategorySlug, description: string) => void;
  adminToggleUserStatus: (userId: string) => void;
  adminSetUserRole: (userId: string, role: PlatformUserSummary['role']) => void;
  adminGrantPartnerAccess: (args: {
    emailOrPhone: string;
    name: string;
    role: 'seller' | 'atelier';
    city?: string;
    kaspiPhone?: string;
    description?: string;
  }) => PlatformUserSummary;
  adminUpdatePaymentStatus: (paymentId: string, status: PaymentStatus) => void;
  resetAllData: () => void;
}

export function isOwnerContact(contact: string | undefined | null): boolean {
  return (contact ?? '').trim().toLowerCase() === SAMMI_OWNER_EMAIL;
}

function normalizeContactClient(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (trimmed.includes('@')) return trimmed;
  const digits = trimmed.replace(/[^\d+]/g, '');
  if (digits.startsWith('8') && digits.length === 11) return `+7${digits.slice(1)}`;
  if (digits.startsWith('7') && digits.length === 11) return `+${digits}`;
  return digits || trimmed;
}

export function getEffectiveUserRole(
  registeredUser: RegisteredCreateUser | null,
  users: PlatformUserSummary[],
): PlatformUserSummary['role'] {
  if (!registeredUser) return 'buyer';
  const norm = normalizeContactClient(registeredUser.contact);
  if (norm === SAMMI_OWNER_EMAIL) return 'admin';
  const match = users.find(
    (u) =>
      u.status === 'active' &&
      (normalizeContactClient(u.email) === norm || normalizeContactClient(u.phone) === norm),
  );
  return match?.role ?? 'buyer';
}

export function canPublishToBuy(role: PlatformUserSummary['role']): boolean {
  return role === 'admin' || role === 'atelier' || role === 'seller';
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `SAMMI-${y}${m}${d}-${rand}`;
}

function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function bgSync(action: string, payload: Record<string, unknown>, after?: () => void): void {
  if (typeof window === 'undefined') return;
  void callPlatformAction(action, payload)
    .then(() => {
      after?.();
    })
    .catch(() => {
      // Offline / guest fallback: local store already updated optimistically
    });
}

const EMPTY_BUYER_PROFILE: BuyerProfileState = {
  name: '',
  email: '',
  phone: '',
  city: '',
  savedStandardSize: 'M',
  savedMeasurements: {},
};

export function calculateAtelierOrderPriceKzt(
  garmentType: CustomDesignProject['garmentType'],
  fabric: FabricItem,
  hasPrint: boolean,
  atelier: AtelierOrganization,
): number {
  const base = CREATE_GARMENT_OPTIONS.find((g) => g.id === garmentType)?.basePriceKzt ?? 30000;
  const printExtra = hasPrint ? 4500 : 0;
  return base + fabric.priceDeltaKzt + printExtra + atelier.baseTailoringKzt;
}

function mergeFabricsWithSeed(customFabrics: FabricItem[]): FabricItem[] {
  const customIds = new Set(customFabrics.map((f) => f.id));
  return [...customFabrics, ...SEED_FABRICS.filter((f) => !customIds.has(f.id))];
}

export const usePlatformStore = create<PlatformStoreState>()(
  persist(
    (set, get) => ({
      cloudConnected: false,
      cloudHydrated: false,
      categories: BUY_CATEGORIES,
      products: SEED_PRODUCTS,
      fabrics: SEED_FABRICS,
      ateliers: SEED_ATELIERS,
      brands: [],
      orders: SEED_ORDERS,
      payments: SEED_PAYMENTS,
      users: SEED_USERS,
      commissions: [],
      placementFees: [],
      staff: [],
      auditLogs: [],
      analytics: null,
      cart: [],
      favorites: [],
      savedDesigns: [],
      tailoringRequests: [],
      materialCatalogRequests: [],
      activeDesignToEdit: null,
      addresses: [],
      buyerProfile: EMPTY_BUYER_PROFILE,
      registeredUser: null,
      activeAtelierId: '',

      applyCloudSnapshot: (snap) => {
        set((s) => {
          const mergedFabrics = mergeFabricsWithSeed(snap.customFabrics ?? []);
          const nextUsers =
            snap.users && snap.users.length > 0
              ? snap.users
              : s.users.length > 0
                ? s.users
                : SEED_USERS;

          // Merge remote orders with any local guest orders placed in this browser
          const remoteOrderIds = new Set(snap.orders.map((o) => o.id));
          const localGuestOrders = s.orders.filter((o) => o.isGuestOrder && !remoteOrderIds.has(o.id));
          const mergedOrders = [...snap.orders, ...localGuestOrders];

          const remotePayIds = new Set(snap.payments.map((p) => p.id));
          const localGuestPays = s.payments.filter(
            (p) => localGuestOrders.some((o) => o.id === p.orderId) && !remotePayIds.has(p.id),
          );
          const mergedPayments = [...snap.payments, ...localGuestPays];

          const nextPatch: Partial<PlatformStoreState> = {
            cloudConnected: snap.dbConnected,
            cloudHydrated: true,
            products: snap.products,
            ateliers: snap.ateliers,
            brands: Array.isArray(snap.brands) ? snap.brands : s.brands,
            fabrics: mergedFabrics,
            orders: mergedOrders,
            payments: mergedPayments,
            users: nextUsers,
            tailoringRequests: Array.isArray(snap.tailoringRequests) ? snap.tailoringRequests : s.tailoringRequests,
            commissions: Array.isArray(snap.commissions) ? snap.commissions : s.commissions,
            placementFees: Array.isArray(snap.placementFees) ? snap.placementFees : s.placementFees,
            staff: Array.isArray(snap.staff) ? snap.staff : s.staff,
            auditLogs: Array.isArray(snap.auditLogs) ? snap.auditLogs : s.auditLogs,
            analytics: snap.analytics !== undefined ? snap.analytics : s.analytics,
            activeAtelierId:
              s.activeAtelierId && snap.ateliers.some((a) => a.id === s.activeAtelierId)
                ? s.activeAtelierId
                : snap.ateliers[0]?.id ?? '',
          };

          if (snap.me) {
            nextPatch.registeredUser = {
              id: snap.me.id,
              contact: snap.me.contact,
              nickname: snap.me.nickname,
              hasSeenSizePrompt: snap.me.hasSeenSizePrompt || Boolean(s.registeredUser?.hasSeenSizePrompt),
              createdAt: snap.me.createdAt,
            };
            nextPatch.buyerProfile = {
              name: snap.me.nickname || s.buyerProfile.name,
              email: snap.me.email || s.buyerProfile.email,
              phone: snap.me.phone || s.buyerProfile.phone,
              city: snap.me.city || s.buyerProfile.city,
              gender: snap.me.gender ?? s.buyerProfile.gender,
              weightKg: snap.me.weightKg ?? s.buyerProfile.weightKg,
              avatarUrl: snap.me.avatarUrl ?? s.buyerProfile.avatarUrl,
              facePhotoUrl: snap.me.facePhotoUrl ?? s.buyerProfile.facePhotoUrl,
              savedStandardSize: snap.me.savedStandardSize || s.buyerProfile.savedStandardSize,
              savedMeasurements:
                Object.keys(snap.me.savedMeasurements ?? {}).length > 0
                  ? snap.me.savedMeasurements
                  : s.buyerProfile.savedMeasurements,
            };
            if (snap.me.addresses.length > 0) nextPatch.addresses = snap.me.addresses;
            if (snap.me.favorites.length > 0) nextPatch.favorites = snap.me.favorites;
            nextPatch.savedDesigns = snap.savedDesigns;
          }

          return nextPatch;
        });
      },

      syncFromCloud: async (guestOrderNumber) => {
        const snap = await fetchPlatformSnapshot(guestOrderNumber);
        if (snap) {
          get().applyCloudSnapshot(snap);
        }
      },

      authRegisterRemote: async ({ contact, password, nickname, gender, weightKg, savedMeasurements }) => {
        const res = await callPlatformAction<{ token: string; snapshot: PlatformCloudSnapshot }>('auth_register', {
          contact: contact.trim(),
          password,
          nickname: nickname.trim(),
          ...(gender ? { gender } : {}),
          ...(typeof weightKg === 'number' ? { weightKg } : {}),
          ...(savedMeasurements ? { savedMeasurements } : {}),
        });
        setSessionToken(res.token);
        get().applyCloudSnapshot(res.snapshot);
      },

      authLoginRemote: async ({ contact, password }) => {
        const res = await callPlatformAction<{ token: string; snapshot: PlatformCloudSnapshot }>('auth_login', {
          contact: contact.trim(),
          password,
        });
        setSessionToken(res.token);
        get().applyCloudSnapshot(res.snapshot);
      },

      changePasswordRemote: async ({ currentPassword, newPassword }) => {
        await callPlatformAction('change_password', { currentPassword, newPassword });
      },

      setActiveDesignToEdit: (design) => set({ activeDesignToEdit: design }),

      createTailoringRequestRemote: async ({ city, buyerPhone, atelierIds, design, fabric }) => {
        const res = await callPlatformAction<{ request: TailoringRequestRecord }>('create_tailoring_request', {
          city,
          buyerPhone,
          atelierIds,
          design,
          fabricName: fabric.name,
          fabricShade: fabric.shadeName,
          fabricHex: fabric.hex,
          fabricComposition: fabric.composition,
          fabricMaterialType: fabric.materialType,
        });
        set((s) => ({ tailoringRequests: [res.request, ...s.tailoringRequests] }));
        return res.request;
      },

      atelierRespondRequestRemote: async (args) => {
        await callPlatformAction('atelier_respond_request', { ...args });
        await get().syncFromCloud();
      },

      buyerSelectAtelierOfferRemote: async (args) => {
        const res = await callPlatformAction<{ order: OrderRecord; request: TailoringRequestRecord }>(
          'buyer_select_atelier_offer',
          { ...args },
        );
        await get().syncFromCloud();
        return res.order;
      },

      retryTailoringRequestRemote: async (args) => {
        const res = await callPlatformAction<{ request: TailoringRequestRecord }>('retry_tailoring_request', {
          ...args,
        });
        await get().syncFromCloud();
        return res.request;
      },

      deletePersonalFaceRemote: async () => {
        await callPlatformAction('delete_personal_face', {});
        set((s) => ({ buyerProfile: { ...s.buyerProfile, facePhotoUrl: undefined } }));
      },

      upsertBrandRemote: async (brand) => {
        const res = await callPlatformAction<{ brand: BrandStoreProfile }>('upsert_brand', { brand });
        await get().syncFromCloud();
        return res.brand;
      },

      adminSetBrandStatusRemote: async (args) => {
        await callPlatformAction('admin_set_brand_status', { ...args });
        await get().syncFromCloud();
      },

      adminUpsertStaffRemote: async (args) => {
        await callPlatformAction('admin_upsert_staff', { ...args });
        await get().syncFromCloud();
      },

      adminToggleStaffRemote: async (staffId, status) => {
        await callPlatformAction('admin_toggle_staff', { staffId, status });
        await get().syncFromCloud();
      },

      adminDeleteStaffRemote: async (staffId) => {
        await callPlatformAction('admin_delete_staff', { staffId });
        await get().syncFromCloud();
      },

      adminMarkCommissionPaidRemote: async (commissionId) => {
        await callPlatformAction('admin_mark_commission_paid', { commissionId });
        await get().syncFromCloud();
      },

      adminAddPlacementFeeRemote: async (args) => {
        await callPlatformAction('admin_add_placement_fee', { ...args });
        await get().syncFromCloud();
      },

      registerCreateUser: ({ contact, nickname }) => {
        const now = new Date().toISOString();
        const trimmedContact = contact.trim();
        const normContact = normalizeContactClient(trimmedContact);
        const isEmail = trimmedContact.includes('@');
        const isOwner = normContact === SAMMI_OWNER_EMAIL;
        const id = isOwner ? 'usr-owner-symbat' : generateId('usr');
        const reg: RegisteredCreateUser = {
          id,
          contact: trimmedContact,
          nickname: nickname.trim() || (isOwner ? 'Symbat' : 'Пользователь'),
          hasSeenSizePrompt: isOwner,
          createdAt: now,
        };
        set((s) => {
          const existing = s.users.find(
            (u) =>
              normalizeContactClient(u.email) === normContact ||
              normalizeContactClient(u.phone) === normContact,
          );
          const nextUsers = existing
            ? s.users.map((u) =>
                u.id === existing.id
                  ? { ...u, name: existing.role === 'admin' ? existing.name : reg.nickname }
                  : u,
              )
            : [
                {
                  id,
                  name: reg.nickname,
                  email: isEmail ? trimmedContact : '—',
                  phone: !isEmail ? trimmedContact : '—',
                  role: (isOwner ? 'admin' : 'buyer') as PlatformUserSummary['role'],
                  city: s.buyerProfile.city || 'Алматы',
                  status: 'active' as const,
                  ordersCount: 0,
                  createdAt: now,
                },
                ...s.users,
              ];
          return {
            registeredUser: reg,
            buyerProfile: {
              ...s.buyerProfile,
              name: s.buyerProfile.name || reg.nickname,
              email: isEmail ? trimmedContact : s.buyerProfile.email,
              phone: !isEmail ? trimmedContact : s.buyerProfile.phone,
            },
            users: nextUsers,
          };
        });
      },

      markSizePromptSeen: () => {
        set((s) => ({
          registeredUser: s.registeredUser ? { ...s.registeredUser, hasSeenSizePrompt: true } : null,
        }));
        bgSync('update_profile', { hasSeenSizePrompt: true });
      },

      requestAtelierMaterialCatalog: ({ atelierId, atelierName, city, buyerContact, garmentTitle, note }) => {
        const req: AtelierMaterialCatalogRequest = {
          id: `mreq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          atelierId,
          atelierName,
          city,
          buyerContact: buyerContact.trim() || 'Клиент SAMMI',
          garmentTitle: garmentTitle.trim() || 'Индивидуальный дизайн',
          note: note?.trim() || undefined,
          status: 'requested',
          createdAt: new Date().toISOString(),
        };
        set((s) => ({
          materialCatalogRequests: [req, ...s.materialCatalogRequests].slice(0, 50),
        }));
        return req;
      },

      fulfillAtelierMaterialCatalogRequest: (requestId) => {
        set((s) => ({
          materialCatalogRequests: s.materialCatalogRequests.map((r) =>
            r.id === requestId ? { ...r, status: 'fulfilled' as const } : r,
          ),
        }));
      },

      signOutCreateUser: () => {
        setSessionToken(null);
        set({
          registeredUser: null,
          buyerProfile: EMPTY_BUYER_PROFILE,
          savedDesigns: [],
          tailoringRequests: [],
          activeDesignToEdit: null,
          orders: [],
          payments: [],
          addresses: [],
          favorites: [],
          users: SEED_USERS,
        });
        void get().syncFromCloud();
      },

      addToCart: (item) =>
        set((state) => {
          const key = `${item.productId}::${item.size}::${item.color}`;
          const existing = state.cart.find((c) => c.key === key);
          if (existing) {
            return {
              cart: state.cart.map((c) =>
                c.key === key ? { ...c, quantity: Math.min(20, c.quantity + item.quantity) } : c,
              ),
            };
          }
          return { cart: [...state.cart, { ...item, key }] };
        }),

      updateCartQty: (key, quantity) =>
        set((state) => ({
          cart:
            quantity <= 0
              ? state.cart.filter((c) => c.key !== key)
              : state.cart.map((c) => (c.key === key ? { ...c, quantity: Math.min(20, quantity) } : c)),
        })),

      removeFromCart: (key) => set((state) => ({ cart: state.cart.filter((c) => c.key !== key) })),
      clearCart: () => set({ cart: [] }),

      toggleFavorite: (productId) => {
        set((state) => ({
          favorites: state.favorites.includes(productId)
            ? state.favorites.filter((id) => id !== productId)
            : [...state.favorites, productId],
        }));
        bgSync('update_profile', { favorites: get().favorites });
      },

      saveDesignProject: (project) => {
        set((state) => {
          const exists = state.savedDesigns.some((d) => d.id === project.id);
          return {
            savedDesigns: exists
              ? state.savedDesigns.map((d) => (d.id === project.id ? project : d))
              : [project, ...state.savedDesigns],
          };
        });
        bgSync('save_design', { design: project });
      },

      deleteDesignProject: (projectId) => {
        set((state) => ({ savedDesigns: state.savedDesigns.filter((d) => d.id !== projectId) }));
        bgSync('delete_design', { designId: projectId });
      },

      updateBuyerProfile: (patch) => {
        set((state) => ({ buyerProfile: { ...state.buyerProfile, ...patch } }));
        bgSync('update_profile', { ...patch });
      },

      saveMeasurements: (size, custom) => {
        set((state) => ({
          buyerProfile: {
            ...state.buyerProfile,
            savedStandardSize: size,
            savedMeasurements: { ...custom },
          },
        }));
        bgSync('update_profile', { savedStandardSize: size, savedMeasurements: custom });
      },

      addAddress: (addr) => {
        const next = [{ ...addr, id: generateId('addr') }, ...get().addresses];
        set({ addresses: next });
        bgSync('update_profile', { addresses: next });
      },

      removeAddress: (id) => {
        const next = get().addresses.filter((a) => a.id !== id);
        set({ addresses: next });
        bgSync('update_profile', { addresses: next });
      },

      addProductReview: (productId, author, rating, comment) => {
        set((s) => ({
          products: s.products.map((p) =>
            p.id === productId
              ? {
                  ...p,
                  reviews: [
                    {
                      id: generateId('rev'),
                      author: author.trim(),
                      rating: Math.max(1, Math.min(5, Math.round(rating))),
                      comment: comment.trim(),
                      createdAt: new Date().toISOString(),
                    },
                    ...p.reviews,
                  ],
                }
              : p,
          ),
        }));
        bgSync('add_product_review', {
          productId,
          author: author.trim(),
          rating: Math.max(1, Math.min(5, Math.round(rating))),
          comment: comment.trim(),
        });
      },

      addAtelierReview: (atelierId, author, rating, comment) => {
        set((s) => ({
          ateliers: s.ateliers.map((a) =>
            a.id === atelierId
              ? {
                  ...a,
                  reviews: [
                    {
                      id: generateId('rev'),
                      author: author.trim(),
                      rating: Math.max(1, Math.min(5, Math.round(rating))),
                      comment: comment.trim(),
                      createdAt: new Date().toISOString(),
                    },
                    ...a.reviews,
                  ],
                }
              : a,
          ),
        }));
        bgSync('add_atelier_review', {
          atelierId,
          author: author.trim(),
          rating: Math.max(1, Math.min(5, Math.round(rating))),
          comment: comment.trim(),
        });
      },

      createReadyMadeOrder: (args) => {
        const state = get();
        const subtotalKzt = state.cart.reduce((sum, line) => sum + line.priceKzt * line.quantity, 0);
        const deliveryKzt = 0;
        const totalKzt = subtotalKzt + deliveryKzt;
        const now = new Date().toISOString();
        const firstLine = state.cart[0];
        const tempId = generateId('ord');
        const order: OrderRecord = {
          id: tempId,
          orderNumber: generateOrderNumber(),
          orderType: 'ready_made',
          isGuestOrder: args.isGuestOrder,
          buyerName: args.buyerName,
          buyerEmail: args.buyerEmail,
          buyerPhone: args.buyerPhone,
          authorAge: args.authorAge,
          parentName: args.parentName,
          parentPhone: args.parentPhone,
          parentConsentConfirmed: args.parentConsentConfirmed,
          deliveryCity: args.deliveryCity,
          deliveryAddress: args.deliveryAddress,
          deliveryNotes: args.deliveryNotes,
          atelierId: firstLine?.manufacturerId ?? '',
          atelierName: firstLine?.manufacturerName ?? 'Продавец SAMMI',
          kaspiPhone: firstLine?.kaspiPhone,
          kaspiQrDataUrl: firstLine?.kaspiQrDataUrl,
          items: state.cart.map((c) => ({
            productId: c.productId,
            title: c.title,
            size: c.size,
            color: c.color,
            priceKzt: c.priceKzt,
            quantity: c.quantity,
            photo: c.photo,
          })),
          subtotalKzt,
          deliveryKzt,
          totalKzt,
          paymentMethod: args.paymentMethod,
          paymentStatus: 'pending',
          fulfillmentStatus: 'pending_confirmation',
          atelierDecision: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        const payment: PaymentTransaction = {
          id: generateId('pay'),
          orderId: order.id,
          orderNumber: order.orderNumber,
          provider: args.paymentMethod,
          amountKzt: totalKzt,
          status: 'pending',
          reference: `KASPI-${order.orderNumber}`,
          kaspiRecipient: firstLine?.kaspiPhone,
          createdAt: now,
        };
        set((s) => ({
          orders: [order, ...s.orders],
          payments: [payment, ...s.payments],
          cart: [],
        }));
        if (typeof window !== 'undefined') {
          void callPlatformAction<{ order?: OrderRecord; payment?: PaymentTransaction }>('create_order', { order })
            .then((res) => {
              if (res.order) {
                set((s) => ({
                  orders: s.orders.map((o) => (o.id === tempId ? res.order! : o)),
                  payments: res.payment
                    ? s.payments.map((p) => (p.orderId === tempId ? res.payment! : p))
                    : s.payments,
                }));
              }
            })
            .catch(() => {});
        }
        return order;
      },

      createCustomDesignOrder: (args) => {
        const now = new Date().toISOString();
        const subtotalKzt = calculateAtelierOrderPriceKzt(
          args.project.garmentType,
          args.fabric,
          args.project.details.printText.trim().length > 0,
          args.atelier,
        );
        const deliveryKzt = 0;
        const totalKzt = subtotalKzt + deliveryKzt;
        const tempId = generateId('ord');
        const order: OrderRecord = {
          id: tempId,
          orderNumber: generateOrderNumber(),
          orderType: 'custom_design',
          isGuestOrder: args.isGuestOrder,
          buyerName: args.buyerName,
          buyerEmail: args.buyerEmail,
          buyerPhone: args.buyerPhone,
          authorAge: args.authorAge,
          parentName: args.parentName,
          parentPhone: args.parentPhone,
          parentConsentConfirmed: args.parentConsentConfirmed,
          deliveryCity: args.deliveryCity,
          deliveryAddress: args.deliveryAddress,
          deliveryNotes: args.deliveryNotes,
          atelierId: args.atelier.id,
          atelierName: args.atelier.name,
          kaspiPhone: args.atelier.kaspiPhone || args.atelier.contactPhone,
          kaspiQrDataUrl: args.atelier.kaspiQrDataUrl,
          customDesign: {
            projectId: args.project.id,
            title: args.project.title,
            garmentType: args.project.garmentType,
            prompt: args.project.prompt,
            fabricName: args.fabric.name,
            fabricShade: args.fabric.shadeName,
            fabricHex: args.fabric.hex,
            fabricComposition: args.fabric.composition,
            fabricMaterialType: args.fabric.materialType,
            details: args.project.details,
            placedDetails: args.project.placedDetails,
            sizing: args.project.sizing,
            referenceImageUrl: args.project.referenceImageUrl,
          },
          subtotalKzt,
          deliveryKzt,
          totalKzt,
          paymentMethod: args.paymentMethod,
          paymentStatus: 'pending',
          fulfillmentStatus: 'pending_confirmation',
          atelierDecision: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        const payment: PaymentTransaction = {
          id: generateId('pay'),
          orderId: order.id,
          orderNumber: order.orderNumber,
          provider: args.paymentMethod,
          amountKzt: totalKzt,
          status: 'pending',
          reference: `KASPI-${order.orderNumber}`,
          kaspiRecipient: args.atelier.kaspiPhone || args.atelier.contactPhone,
          createdAt: now,
        };
        set((s) => ({
          orders: [order, ...s.orders],
          payments: [payment, ...s.payments],
          savedDesigns: s.savedDesigns.some((d) => d.id === args.project.id)
            ? s.savedDesigns
            : [args.project, ...s.savedDesigns],
        }));
        bgSync('save_design', { design: args.project });
        if (typeof window !== 'undefined') {
          void callPlatformAction<{ order?: OrderRecord; payment?: PaymentTransaction }>('create_order', { order })
            .then((res) => {
              if (res.order) {
                set((s) => ({
                  orders: s.orders.map((o) => (o.id === tempId ? res.order! : o)),
                  payments: res.payment
                    ? s.payments.map((p) => (p.orderId === tempId ? res.payment! : p))
                    : s.payments,
                }));
              }
            })
            .catch(() => {});
        }
        return order;
      },

      markKaspiTransferSent: (orderId) => {
        const target = get().orders.find((o) => o.id === orderId);
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, paymentStatus: 'pending_verification', updatedAt: new Date().toISOString() } : o,
          ),
          payments: s.payments.map((p) => (p.orderId === orderId ? { ...p, status: 'pending_verification' } : p)),
        }));
        bgSync('mark_kaspi_sent', {
          orderId,
          ...(target?.qrToken ? { qrToken: target.qrToken } : {}),
        });
      },

      verifyPaymentReceived: (orderId) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, paymentStatus: 'paid', updatedAt: new Date().toISOString() } : o,
          ),
          payments: s.payments.map((p) => (p.orderId === orderId ? { ...p, status: 'paid' } : p)),
        }));
        bgSync('verify_payment', { orderId }, () => void get().syncFromCloud());
      },

      setActiveAtelierId: (atelierId) => set({ activeAtelierId: atelierId }),

      registerAtelierApplication: (app) => {
        const created: AtelierOrganization = {
          ...app,
          id: generateId('atelier'),
          reviews: [],
          completedOrders: 0,
          verificationStatus: 'pending',
        };
        set((s) => ({
          ateliers: [created, ...s.ateliers],
          activeAtelierId: s.activeAtelierId || created.id,
        }));
        bgSync('register_atelier', { atelier: app }, () => void get().syncFromCloud());
        return created;
      },

      updateAtelierProfile: (atelierId, patch) => {
        set((s) => ({
          ateliers: s.ateliers.map((a) => (a.id === atelierId ? { ...a, ...patch } : a)),
        }));
        bgSync('update_atelier', { atelierId, patch }, () => void get().syncFromCloud());
      },

      sellerPublishProduct: (product) => {
        const created: ReadyProduct = {
          ...product,
          id: generateId('prod'),
          reviews: [],
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ products: [created, ...s.products] }));
        bgSync('publish_product', { product: created }, () => void get().syncFromCloud());
        return created;
      },

      atelierDecideOrder: (orderId, decision, reason) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  atelierDecision: decision,
                  atelierRejectionReason: decision === 'rejected' ? reason : undefined,
                  fulfillmentStatus:
                    decision === 'accepted' && o.fulfillmentStatus === 'pending_confirmation'
                      ? 'confirmed'
                      : o.fulfillmentStatus,
                  updatedAt: new Date().toISOString(),
                }
              : o,
          ),
        }));
        bgSync('atelier_decide_order', { orderId, decision, reason });
      },

      updateOrderFulfillmentStatus: (orderId, status) => {
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  fulfillmentStatus: status,
                  atelierDecision: status !== 'pending_confirmation' ? 'accepted' : o.atelierDecision,
                  updatedAt: new Date().toISOString(),
                }
              : o,
          ),
        }));
        bgSync('update_order_status', { orderId, status });
      },

      adminVerifyAtelier: (atelierId, status, note) => {
        set((s) => ({
          ateliers: s.ateliers.map((a) =>
            a.id === atelierId ? { ...a, verificationStatus: status, rejectionNote: note } : a,
          ),
        }));
        bgSync('admin_verify_atelier', { atelierId, status, note }, () => void get().syncFromCloud());
      },

      adminAddProduct: (product) => {
        const created: ReadyProduct = {
          ...product,
          id: generateId('prod'),
          reviews: [],
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ products: [created, ...s.products] }));
        bgSync('publish_product', { product: created }, () => void get().syncFromCloud());
      },

      adminDeleteProduct: (productId) => {
        set((s) => ({ products: s.products.filter((p) => p.id !== productId) }));
        bgSync('delete_product', { productId });
      },

      adminAddFabric: (fabric) => {
        const created: FabricItem = { ...fabric, id: generateId('fab') };
        set((s) => ({ fabrics: [created, ...s.fabrics] }));
        bgSync('admin_add_fabric', { fabric: created }, () => void get().syncFromCloud());
      },

      adminDeleteFabric: (fabricId) => {
        set((s) => ({ fabrics: s.fabrics.filter((f) => f.id !== fabricId) }));
        bgSync('admin_delete_fabric', { fabricId });
      },

      adminAddCategory: (name, slug, description) =>
        set((s) => {
          if (s.categories.some((c) => c.slug === slug)) return s;
          return {
            categories: [...s.categories, { slug, name, description, image: '/images/garment-hoodie.jpg' }],
          };
        }),

      adminToggleUserStatus: (userId) => {
        set((s) => ({
          users: s.users.map((u) =>
            u.id === userId && u.email.toLowerCase() !== SAMMI_OWNER_EMAIL
              ? { ...u, status: u.status === 'active' ? 'blocked' : 'active' }
              : u,
          ),
        }));
        bgSync('admin_toggle_user', { userId });
      },

      adminSetUserRole: (userId, role) => {
        set((s) => ({
          users: s.users.map((u) =>
            u.id === userId && u.email.toLowerCase() !== SAMMI_OWNER_EMAIL ? { ...u, role } : u,
          ),
        }));
        bgSync('admin_set_role', { userId, role }, () => void get().syncFromCloud());
      },

      adminGrantPartnerAccess: ({ emailOrPhone, name, role, city, kaspiPhone, description }) => {
        const now = new Date().toISOString();
        const trimmed = emailOrPhone.trim();
        const norm = normalizeContactClient(trimmed);
        const isEmail = trimmed.includes('@');
        const partnerName = name.trim() || trimmed;
        const partnerCity = city?.trim() || 'Алматы';
        const state = get();
        const existing = state.users.find(
          (u) => normalizeContactClient(u.email) === norm || normalizeContactClient(u.phone) === norm,
        );

        const updatedUser: PlatformUserSummary = existing
          ? {
              ...existing,
              name: partnerName,
              role: existing.email.toLowerCase() === SAMMI_OWNER_EMAIL ? 'admin' : role,
              city: partnerCity,
              status: 'active',
            }
          : {
              id: generateId('usr'),
              name: partnerName,
              email: isEmail ? trimmed : '—',
              phone: !isEmail ? trimmed : kaspiPhone?.trim() || '—',
              role,
              city: partnerCity,
              status: 'active',
              ordersCount: 0,
              createdAt: now,
            };

        set((s) => {
          const nextUsers = existing
            ? s.users.map((u) => (u.id === existing.id ? updatedUser : u))
            : [updatedUser, ...s.users];

          let nextAteliers = s.ateliers;
          if (role === 'atelier') {
            const hasAtelier = s.ateliers.some(
              (a) =>
                normalizeContactClient(a.contactEmail) === norm ||
                a.name.trim().toLowerCase() === partnerName.toLowerCase(),
            );
            if (!hasAtelier) {
              const newAtelier: AtelierOrganization = {
                id: generateId('atl'),
                name: partnerName,
                type: 'atelier',
                city: partnerCity,
                country: 'Казахстан',
                description:
                  description?.trim() ||
                  'Официальный партнёр SAMMI AI — индивидуальный пошив и готовые изделия.',
                specializations: ['dress', 'skirt', 'coat', 'shirt', 'tshirt', 'hoodie', 'trousers', 'jeans'],
                turnaroundDays: '5–7 дней',
                baseTailoringKzt: 15000,
                reviews: [],
                completedOrders: 0,
                portfolio: [],
                contactEmail: isEmail ? trimmed : SAMMI_OWNER_EMAIL,
                contactPhone: kaspiPhone?.trim() || (!isEmail ? trimmed : 'Уточняется'),
                kaspiPhone: kaspiPhone?.trim() || (!isEmail ? trimmed : undefined),
                verificationStatus: 'approved',
              };
              nextAteliers = [newAtelier, ...s.ateliers];
            }
          }

          return { users: nextUsers, ateliers: nextAteliers };
        });

        bgSync(
          'admin_grant_partner',
          {
            emailOrPhone: trimmed,
            name: partnerName,
            role,
            city: partnerCity,
            kaspiPhone: kaspiPhone?.trim() || undefined,
            description: description?.trim() || undefined,
          },
          () => void get().syncFromCloud(),
        );

        return updatedUser;
      },

      adminUpdatePaymentStatus: (paymentId, status) => {
        set((s) => {
          const target = s.payments.find((p) => p.id === paymentId);
          return {
            payments: s.payments.map((p) => (p.id === paymentId ? { ...p, status } : p)),
            orders: target
              ? s.orders.map((o) =>
                  o.id === target.orderId
                    ? { ...o, paymentStatus: status, updatedAt: new Date().toISOString() }
                    : o,
                )
              : s.orders,
          };
        });
        bgSync('admin_update_payment', { paymentId, status });
      },

      resetAllData: () =>
        set({
          categories: BUY_CATEGORIES,
          products: [],
          fabrics: SEED_FABRICS,
          ateliers: [],
          orders: [],
          payments: [],
          users: SEED_USERS,
          cart: [],
          favorites: [],
          savedDesigns: [],
          addresses: [],
          buyerProfile: EMPTY_BUYER_PROFILE,
          registeredUser: null,
          activeAtelierId: '',
        }),
    }),
    {
      name: 'sammi-platform-store-v4',
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Partial<PlatformStoreState>;
        const existingFabrics = Array.isArray(persisted.fabrics) ? persisted.fabrics : [];
        const existingIds = new Set(existingFabrics.map((f) => f.id));
        const mergedFabrics = [
          ...existingFabrics,
          ...SEED_FABRICS.filter((f) => !existingIds.has(f.id)),
        ];
        const existingUsers = Array.isArray(persisted.users) ? persisted.users : [];
        const hasOwner = existingUsers.some((u) => u.email.trim().toLowerCase() === SAMMI_OWNER_EMAIL);
        const mergedUsers = hasOwner ? existingUsers : [...SEED_USERS, ...existingUsers];
        const builtinCatMap = new Map(BUY_CATEGORIES.map((c) => [c.slug, c]));
        const persistedCats = Array.isArray(persisted.categories) ? persisted.categories : [];
        const mergedCategories = [
          ...BUY_CATEGORIES,
          ...persistedCats.filter((c) => !builtinCatMap.has(c.slug)),
        ];
        return {
          ...currentState,
          ...persisted,
          categories: mergedCategories,
          fabrics: mergedFabrics,
          users: mergedUsers,
        };
      },
    },
  ),
);
