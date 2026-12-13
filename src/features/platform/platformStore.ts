import { create } from 'zustand';
import { persist } from 'zustand/middleware';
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
import type {
  AtelierOrganization,
  BuyCategory,
  BuyCategorySlug,
  CustomDesignProject,
  CustomMeasurements,
  DeliveryAddress,
  FabricItem,
  GuestCartItem,
  OrderLifecycleStatus,
  OrderRecord,
  PaymentMethod,
  PaymentStatus,
  PaymentTransaction,
  PlatformUserSummary,
  ReadyProduct,
  StandardSize,
} from './types';

export interface BuyerProfileState {
  name: string;
  email: string;
  phone: string;
  city: string;
  savedStandardSize: StandardSize;
  savedMeasurements: CustomMeasurements;
}

export interface PlatformStoreState {
  categories: BuyCategory[];
  products: ReadyProduct[];
  fabrics: FabricItem[];
  ateliers: AtelierOrganization[];
  orders: OrderRecord[];
  payments: PaymentTransaction[];
  users: PlatformUserSummary[];
  cart: GuestCartItem[];
  favorites: string[];
  savedDesigns: CustomDesignProject[];
  addresses: DeliveryAddress[];
  buyerProfile: BuyerProfileState;
  activeAtelierId: string;

  // Cart actions (guest-friendly, no registration required)
  addToCart: (item: Omit<GuestCartItem, 'key'>) => void;
  updateCartQty: (key: string, quantity: number) => void;
  removeFromCart: (key: string) => void;
  clearCart: () => void;

  // Favorites
  toggleFavorite: (productId: string) => void;

  // Saved designs
  saveDesignProject: (project: CustomDesignProject) => void;
  deleteDesignProject: (projectId: string) => void;

  // Buyer profile & addresses
  updateBuyerProfile: (patch: Partial<BuyerProfileState>) => void;
  saveMeasurements: (size: StandardSize, custom: CustomMeasurements) => void;
  addAddress: (addr: Omit<DeliveryAddress, 'id'>) => void;
  removeAddress: (id: string) => void;

  // Orders & Payments
  createReadyMadeOrder: (args: {
    buyerName: string;
    buyerEmail: string;
    buyerPhone: string;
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
    deliveryCity: string;
    deliveryAddress: string;
    deliveryNotes?: string;
    paymentMethod: PaymentMethod;
    isGuestOrder: boolean;
  }) => OrderRecord;

  confirmDemoPayment: (orderId: string) => void;

  // Atelier actions
  setActiveAtelierId: (atelierId: string) => void;
  registerAtelierApplication: (app: Omit<AtelierOrganization, 'id' | 'rating' | 'completedOrders' | 'verificationStatus'>) => AtelierOrganization;
  atelierDecideOrder: (orderId: string, decision: 'accepted' | 'rejected', reason?: string) => void;
  updateOrderFulfillmentStatus: (orderId: string, status: OrderLifecycleStatus) => void;

  // Admin actions
  adminVerifyAtelier: (atelierId: string, status: 'approved' | 'rejected', note?: string) => void;
  adminAddProduct: (product: Omit<ReadyProduct, 'id' | 'createdAt'>) => void;
  adminDeleteProduct: (productId: string) => void;
  adminAddFabric: (fabric: Omit<FabricItem, 'id'>) => void;
  adminDeleteFabric: (fabricId: string) => void;
  adminAddCategory: (name: string, slug: BuyCategorySlug, description: string) => void;
  adminToggleUserStatus: (userId: string) => void;
  adminUpdatePaymentStatus: (paymentId: string, status: PaymentStatus) => void;
  resetDemoData: () => void;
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

const DEFAULT_BUYER_PROFILE: BuyerProfileState = {
  name: 'Алина Нурланова',
  email: 'alina@example.kz',
  phone: '+7 (701) 345-67-89',
  city: 'Алматы',
  savedStandardSize: 'M',
  savedMeasurements: {
    heightCm: 170,
    chestCm: 90,
    waistCm: 68,
    hipsCm: 96,
    shoulderWidthCm: 40,
    sleeveLengthCm: 60,
  },
};

const DEFAULT_ADDRESSES: DeliveryAddress[] = [
  {
    id: 'addr-1',
    label: 'Дом (Алматы)',
    recipientName: 'Алина Нурланова',
    phone: '+7 (701) 345-67-89',
    city: 'Алматы',
    streetAddress: 'пр. Достык, 114, кв. 42',
    notes: 'Домофон 42',
  },
];

export function estimateDesignPriceKzt(garmentType: CustomDesignProject['garmentType'], fabric: FabricItem, hasPrint: boolean, atelier?: AtelierOrganization): number {
  const base = CREATE_GARMENT_OPTIONS.find((g) => g.id === garmentType)?.basePriceKzt ?? 30000;
  const printExtra = hasPrint ? 4500 : 0;
  const tailoring = atelier ? atelier.baseTailoringKzt : 11000;
  return base + fabric.priceDeltaKzt + printExtra + tailoring;
}

export const usePlatformStore = create<PlatformStoreState>()(
  persist(
    (set, get) => ({
      categories: BUY_CATEGORIES,
      products: SEED_PRODUCTS,
      fabrics: SEED_FABRICS,
      ateliers: SEED_ATELIERS,
      orders: SEED_ORDERS,
      payments: SEED_PAYMENTS,
      users: SEED_USERS,
      cart: [],
      favorites: ['prod-amethyst-hoodie', 'prod-ivory-coat'],
      savedDesigns: [],
      addresses: DEFAULT_ADDRESSES,
      buyerProfile: DEFAULT_BUYER_PROFILE,
      activeAtelierId: SEED_ATELIERS[0]!.id,

      addToCart: (item) =>
        set((state) => {
          const key = `${item.productId}::${item.size}::${item.color}`;
          const existing = state.cart.find((c) => c.key === key);
          if (existing) {
            return {
              cart: state.cart.map((c) => (c.key === key ? { ...c, quantity: Math.min(20, c.quantity + item.quantity) } : c)),
            };
          }
          return { cart: [...state.cart, { ...item, key }] };
        }),

      updateCartQty: (key, quantity) =>
        set((state) => ({
          cart: quantity <= 0 ? state.cart.filter((c) => c.key !== key) : state.cart.map((c) => (c.key === key ? { ...c, quantity: Math.min(20, quantity) } : c)),
        })),

      removeFromCart: (key) => set((state) => ({ cart: state.cart.filter((c) => c.key !== key) })),
      clearCart: () => set({ cart: [] }),

      toggleFavorite: (productId) =>
        set((state) => ({
          favorites: state.favorites.includes(productId)
            ? state.favorites.filter((id) => id !== productId)
            : [...state.favorites, productId],
        })),

      saveDesignProject: (project) =>
        set((state) => {
          const exists = state.savedDesigns.some((d) => d.id === project.id);
          return {
            savedDesigns: exists
              ? state.savedDesigns.map((d) => (d.id === project.id ? project : d))
              : [project, ...state.savedDesigns],
          };
        }),

      deleteDesignProject: (projectId) =>
        set((state) => ({ savedDesigns: state.savedDesigns.filter((d) => d.id !== projectId) })),

      updateBuyerProfile: (patch) =>
        set((state) => ({ buyerProfile: { ...state.buyerProfile, ...patch } })),

      saveMeasurements: (size, custom) =>
        set((state) => ({
          buyerProfile: {
            ...state.buyerProfile,
            savedStandardSize: size,
            savedMeasurements: { ...custom },
          },
        })),

      addAddress: (addr) =>
        set((state) => ({
          addresses: [{ ...addr, id: generateId('addr') }, ...state.addresses],
        })),

      removeAddress: (id) =>
        set((state) => ({ addresses: state.addresses.filter((a) => a.id !== id) })),

      createReadyMadeOrder: (args) => {
        const state = get();
        const subtotalKzt = state.cart.reduce((sum, line) => sum + line.priceKzt * line.quantity, 0);
        const deliveryKzt = subtotalKzt >= 50000 ? 0 : 2500;
        const totalKzt = subtotalKzt + deliveryKzt;
        const now = new Date().toISOString();
        const firstLine = state.cart[0];
        const order: OrderRecord = {
          id: generateId('ord'),
          orderNumber: generateOrderNumber(),
          orderType: 'ready_made',
          isGuestOrder: args.isGuestOrder,
          buyerName: args.buyerName,
          buyerEmail: args.buyerEmail,
          buyerPhone: args.buyerPhone,
          deliveryCity: args.deliveryCity,
          deliveryAddress: args.deliveryAddress,
          deliveryNotes: args.deliveryNotes,
          atelierId: firstLine?.manufacturerId ?? 'atelier-nomad-studio',
          atelierName: firstLine?.manufacturerName ?? 'SAMMI Partner',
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
          reference: `${args.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
          createdAt: now,
        };
        set((s) => ({
          orders: [order, ...s.orders],
          payments: [payment, ...s.payments],
          cart: [],
        }));
        return order;
      },

      createCustomDesignOrder: (args) => {
        const now = new Date().toISOString();
        const subtotalKzt = estimateDesignPriceKzt(
          args.project.garmentType,
          args.fabric,
          args.project.details.printText.trim().length > 0,
          args.atelier,
        );
        const deliveryKzt = subtotalKzt >= 50000 ? 0 : 2500;
        const totalKzt = subtotalKzt + deliveryKzt;
        const order: OrderRecord = {
          id: generateId('ord'),
          orderNumber: generateOrderNumber(),
          orderType: 'custom_design',
          isGuestOrder: args.isGuestOrder,
          buyerName: args.buyerName,
          buyerEmail: args.buyerEmail,
          buyerPhone: args.buyerPhone,
          deliveryCity: args.deliveryCity,
          deliveryAddress: args.deliveryAddress,
          deliveryNotes: args.deliveryNotes,
          atelierId: args.atelier.id,
          atelierName: args.atelier.name,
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
            sizing: args.project.sizing,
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
          reference: `${args.paymentMethod.toUpperCase()}-${Math.floor(100000 + Math.random() * 900000)}`,
          createdAt: now,
        };
        set((s) => ({
          orders: [order, ...s.orders],
          payments: [payment, ...s.payments],
          savedDesigns: s.savedDesigns.some((d) => d.id === args.project.id)
            ? s.savedDesigns
            : [args.project, ...s.savedDesigns],
        }));
        return order;
      },

      confirmDemoPayment: (orderId) =>
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId ? { ...o, paymentStatus: 'paid', updatedAt: new Date().toISOString() } : o,
          ),
          payments: s.payments.map((p) => (p.orderId === orderId ? { ...p, status: 'paid' } : p)),
        })),

      setActiveAtelierId: (atelierId) => set({ activeAtelierId: atelierId }),

      registerAtelierApplication: (app) => {
        const created: AtelierOrganization = {
          ...app,
          id: generateId('atelier'),
          rating: 5.0,
          completedOrders: 0,
          verificationStatus: 'pending',
        };
        set((s) => ({ ateliers: [created, ...s.ateliers] }));
        return created;
      },

      atelierDecideOrder: (orderId, decision, reason) =>
        set((s) => ({
          orders: s.orders.map((o) =>
            o.id === orderId
              ? {
                  ...o,
                  atelierDecision: decision,
                  atelierRejectionReason: decision === 'rejected' ? reason : undefined,
                  fulfillmentStatus: decision === 'accepted' && o.fulfillmentStatus === 'pending_confirmation' ? 'confirmed' : o.fulfillmentStatus,
                  updatedAt: new Date().toISOString(),
                }
              : o,
          ),
        })),

      updateOrderFulfillmentStatus: (orderId, status) =>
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
        })),

      adminVerifyAtelier: (atelierId, status, note) =>
        set((s) => ({
          ateliers: s.ateliers.map((a) =>
            a.id === atelierId ? { ...a, verificationStatus: status, rejectionNote: note } : a,
          ),
        })),

      adminAddProduct: (product) =>
        set((s) => ({
          products: [
            {
              ...product,
              id: generateId('prod'),
              createdAt: new Date().toISOString(),
            },
            ...s.products,
          ],
        })),

      adminDeleteProduct: (productId) =>
        set((s) => ({ products: s.products.filter((p) => p.id !== productId) })),

      adminAddFabric: (fabric) =>
        set((s) => ({
          fabrics: [{ ...fabric, id: generateId('fab') }, ...s.fabrics],
        })),

      adminDeleteFabric: (fabricId) =>
        set((s) => ({ fabrics: s.fabrics.filter((f) => f.id !== fabricId) })),

      adminAddCategory: (name, slug, description) =>
        set((s) => {
          if (s.categories.some((c) => c.slug === slug)) return s;
          return {
            categories: [...s.categories, { slug, name, description, image: '/images/garment-hoodie.jpg' }],
          };
        }),

      adminToggleUserStatus: (userId) =>
        set((s) => ({
          users: s.users.map((u) =>
            u.id === userId ? { ...u, status: u.status === 'active' ? 'blocked' : 'active' } : u,
          ),
        })),

      adminUpdatePaymentStatus: (paymentId, status) =>
        set((s) => {
          const target = s.payments.find((p) => p.id === paymentId);
          return {
            payments: s.payments.map((p) => (p.id === paymentId ? { ...p, status } : p)),
            orders: target
              ? s.orders.map((o) =>
                  o.id === target.orderId ? { ...o, paymentStatus: status, updatedAt: new Date().toISOString() } : o,
                )
              : s.orders,
          };
        }),

      resetDemoData: () =>
        set({
          categories: BUY_CATEGORIES,
          products: SEED_PRODUCTS,
          fabrics: SEED_FABRICS,
          ateliers: SEED_ATELIERS,
          orders: SEED_ORDERS,
          payments: SEED_PAYMENTS,
          users: SEED_USERS,
          cart: [],
          favorites: ['prod-amethyst-hoodie', 'prod-ivory-coat'],
          savedDesigns: [],
          addresses: DEFAULT_ADDRESSES,
          buyerProfile: DEFAULT_BUYER_PROFILE,
          activeAtelierId: SEED_ATELIERS[0]!.id,
        }),
    }),
    {
      name: 'sammi-platform-store-v1',
    },
  ),
);
