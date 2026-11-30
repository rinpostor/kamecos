import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

interface CleanupResult {
  deletedStorage: number;
  deletedRows: number;
  errors: string[];
}

serve(async (req) => {
  const startTime = Date.now();
  const result: CleanupResult = {
    deletedStorage: 0,
    deletedRows: 0,
    errors: [],
  };

  try {
    // 1. Ambil item yang sudah expired (expires_at < now())
    const { data: expiredItems, error: fetchError } = await supabase
      .from("gallery_items")
      .select("id, image_url")
      .lt("expires_at", new Date().toISOString());

    if (fetchError) {
      throw new Error(`Fetch expired items failed: ${fetchError.message}`);
    }

    if (!expiredItems || expiredItems.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: "No expired items to clean up",
          ...result,
          durationMs: Date.now() - startTime,
        }),
        { headers: { "Content-Type": "application/json" }, status: 200 },
      );
    }

    console.log(`Found ${expiredItems.length} expired gallery items`);

    // 2. Hapus file dari storage bucket 'galleries'
    const objectPaths = expiredItems.map((item) => item.image_url);
    const { error: storageError } = await supabase.storage
      .from("galleries")
      .remove(objectPaths);

    if (storageError) {
      result.errors.push(`Storage remove failed: ${storageError.message}`);
    } else {
      result.deletedStorage = objectPaths.length;
      console.log(`Deleted ${objectPaths.length} files from storage`);
    }

    // 3. Hapus row dari gallery_items
    const expiredIds = expiredItems.map((item) => item.id);
    const { error: deleteError } = await supabase
      .from("gallery_items")
      .delete()
      .in("id", expiredIds);

    if (deleteError) {
      result.errors.push(`DB delete failed: ${deleteError.message}`);
    } else {
      result.deletedRows = expiredIds.length;
      console.log(`Deleted ${expiredIds.length} rows from gallery_items`);
    }

    // 4. (Optional) Cleanup orphaned files - file di storage yang tidak punya row di gallery_items
    // Hanya jalan kalau tidak ada error di atas
    if (result.errors.length === 0) {
      try {
        // List semua file di bucket galleries
        const { data: storageFiles, error: listError } = await supabase.storage
          .from("galleries")
          .list("", { limit: 10000, offset: 0 });

        if (!listError && storageFiles) {
          const storagePaths = new Set(storageFiles.map((f) => f.name));
          const { data: dbPaths, error: dbFetchError } = await supabase
            .from("gallery_items")
            .select("image_url");

          if (!dbFetchError && dbPaths) {
            const dbPathSet = new Set(dbPaths.map((r) => r.image_url));
            const orphanedPaths = [...storagePaths].filter((p) => !dbPathSet.has(p));

            if (orphanedPaths.length > 0) {
              const { error: orphanError } = await supabase.storage
                .from("galleries")
                .remove(orphanedPaths);

              if (!orphanError) {
                console.log(`Cleaned ${orphanedPaths.length} orphaned files from storage`);
              }
            }
          }
        }
      } catch (e) {
        console.warn("Orphan cleanup skipped:", e);
      }
    }

    return new Response(
      JSON.stringify({
        success: result.errors.length === 0,
        message: result.errors.length === 0
          ? "Cleanup completed successfully"
          : "Cleanup completed with errors",
        ...result,
        durationMs: Date.now() - startTime,
      }),
      {
        headers: { "Content-Type": "application/json" },
        status: result.errors.length === 0 ? 200 : 500,
      },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({
        success: false,
        message: error instanceof Error ? error.message : "Unknown error",
        ...result,
        durationMs: Date.now() - startTime,
      }),
      { headers: { "Content-Type": "application/json" }, status: 500 },
    );
  }
});