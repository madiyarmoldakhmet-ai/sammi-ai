import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { useFirestoreSync } from '@/features/platform/useFirestoreSync';
import { SammiAccountPage } from '@/features/account/SammiAccountPage';
import { AdminApplicationsPage } from '@/features/admin/AdminApplicationsPage';
import { SammiAdminPage } from '@/features/admin/SammiAdminPage';
import { AiDesignerPage } from '@/features/ai-designer/AiDesignerPage';
import { AtelierPortalPage } from '@/features/atelier/AtelierPortalPage';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { GuestOnly, RequireAdmin, RequireAuth } from '@/features/auth/guards';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignUpPage } from '@/features/auth/SignUpPage';
import { ApplyPage } from '@/features/business/ApplyPage';
import { BusinessPage } from '@/features/business/BusinessPage';
import { BrandCatalogPage } from '@/features/buy/BrandCatalogPage';
import { BrandStudioPage } from '@/features/buy/BrandStudioPage';
import { SammiBuyCatalogPage } from '@/features/buy/SammiBuyCatalogPage';
import { SammiCartCheckoutPage } from '@/features/buy/SammiCartCheckoutPage';
import { SammiProductPage } from '@/features/buy/SammiProductPage';
import { ProtectedOrderPage } from '@/features/orders/ProtectedOrderPage';
import { CreateWizardPage } from '@/features/create/CreateWizardPage';
import { DesignsPage } from '@/features/editor/DesignsPage';
import { EditorPage } from '@/features/editor/EditorPage';
import { HomePage } from '@/features/home/HomePage';
import { LibraryPage } from '@/features/library/LibraryPage';
import { SellerPage } from '@/features/marketplace/SellerPage';
import { SellerEditProductPage, SellerNewProductPage } from '@/features/marketplace/SellerProductPage';
import { ShopPage } from '@/features/marketplace/ShopPage';
import { StatusPage } from '@/features/status/StatusPage';
import { SupportPage } from '@/features/support/SupportPage';
import { isSupabaseConfigured } from '@/shared/lib/supabase';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { NotFound } from '@/shared/ui/NotFound';
import { Layout } from './Layout';

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

export function App() {
  useFirestoreSync();
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthProvider>
            <Routes>
              <Route element={<Layout />}>
                {/* Public SAMMI Create + Buy storefront & guest-friendly flows */}
                <Route path="/" element={<HomePage />} />
                <Route path="/create" element={<CreateWizardPage />} />
                <Route path="/buy" element={<SammiBuyCatalogPage />} />
                <Route path="/buy/brand/:brandId" element={<BrandCatalogPage />} />
                <Route path="/buy/product/:productId" element={<SammiProductPage />} />
                <Route path="/buy/shops/:slug" element={<ShopPage />} />
                <Route path="/brand-studio" element={<BrandStudioPage />} />
                <Route path="/order/:qrToken" element={<ProtectedOrderPage />} />
                <Route path="/cart" element={<SammiCartCheckoutPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/atelier" element={<AtelierPortalPage />} />
                <Route path="/support" element={<SupportPage />} />
                <Route path="/system-status" element={<StatusPage />} />

                {/* 2D Studio is directly accessible locally in demo mode, or auth-gated when Supabase is connected */}
                {!isSupabaseConfigured ? (
                  <>
                    <Route path="/account" element={<SammiAccountPage />} />
                    <Route path="/admin" element={<SammiAdminPage />} />
                    <Route path="/studio" element={<EditorPage />} />
                    <Route path="/studio/:designId" element={<EditorPage />} />
                    <Route path="/designs" element={<DesignsPage />} />
                    <Route path="/ai-designer" element={<AiDesignerPage />} />
                    <Route path="/business" element={<BusinessPage />} />
                    <Route path="/business/apply" element={<ApplyPage />} />
                    <Route path="/seller" element={<SellerPage />} />
                    <Route path="/seller/products/new" element={<SellerNewProductPage />} />
                    <Route path="/seller/products/:productId" element={<SellerEditProductPage />} />
                  </>
                ) : (
                  <>
                    <Route element={<RequireAuth />}>
                      <Route path="/account" element={<SammiAccountPage />} />
                      <Route path="/business" element={<BusinessPage />} />
                      <Route path="/business/apply" element={<ApplyPage />} />
                      <Route path="/seller" element={<SellerPage />} />
                      <Route path="/seller/products/new" element={<SellerNewProductPage />} />
                      <Route path="/seller/products/:productId" element={<SellerEditProductPage />} />
                      <Route path="/designs" element={<DesignsPage />} />
                      <Route path="/ai-designer" element={<AiDesignerPage />} />
                      <Route path="/studio" element={<EditorPage />} />
                      <Route path="/studio/:designId" element={<EditorPage />} />
                    </Route>
                    <Route element={<RequireAdmin />}>
                      <Route path="/admin" element={<SammiAdminPage />} />
                      <Route path="/admin/applications" element={<AdminApplicationsPage />} />
                    </Route>
                  </>
                )}

                <Route element={<GuestOnly />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/signup" element={<SignUpPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>
                <Route path="/reset-password" element={<ResetPasswordPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Routes>
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
