import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useUserAssetProvider } from '@/features/assets/useUserAssetProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { createDesign } from '@/features/editor/persistence/designApi';
import { validateForSave } from '@/features/editor/persistence/designRows';
import { AiDesigner, type OpenInEditorArgs } from './AiDesigner';
import { fetchDesignerStatus, linkGenerationToDesign, listGenerations } from './api/designerApi';

/** Route wrapper (/ai-designer, signed-in users): supplies service status, history and the "open in editor" action. */
export function AiDesignerPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // Offer the user's uploaded images to the AI while this screen is open (Stage 6.2).
  useUserAssetProvider();
  const status = useQuery({ queryKey: ['ai-status'], queryFn: fetchDesignerStatus, retry: false });
  const history = useQuery({ queryKey: ['ai-generations'], queryFn: () => listGenerations(12), retry: false });

  const openInEditor = useCallback(async ({ spec, title, generationId, existingDesignId }: OpenInEditorArgs): Promise<string> => {
    if (existingDesignId) {
      navigate(`/studio/${existingDesignId}`);
      return existingDesignId;
    }
    const check = validateForSave(title, spec);
    if (!check.ok) throw new Error(check.message);
    const designId = await createDesign(user?.id ?? '', check.title, check.spec);
    void queryClient.invalidateQueries({ queryKey: ['designs'] });
    // The design exists now. A failed link must not block the user from reaching their design, so it is not fatal.
    if (generationId) await linkGenerationToDesign(generationId, designId).catch((e: unknown) => console.error('Link failed:', e instanceof Error ? e.message : 'unknown'));
    navigate(`/studio/${designId}`);
    return designId;
  }, [navigate, queryClient, user?.id]);

  return (
    <AiDesigner
      status={status.isPending ? { state: 'loading' } : status.isError ? { state: 'error', message: status.error.message } : { state: 'ready', data: status.data }}
      history={{ loading: history.isPending, error: history.isError ? history.error.message : null, items: history.data?.items ?? [] }}
      onOpenInEditor={openInEditor}
    />
  );
}
