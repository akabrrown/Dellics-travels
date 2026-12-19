import { NextRequest, NextResponse } from "next/server";
import { ADMIN_CONFIG } from "@/lib/config";

const PARTNER_ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/svg+xml",
  "image/webp",
]);

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";
    const cookieToken = req.cookies.get("dellics_admin_auth")?.value?.trim() || "";
    const token = bearer || cookieToken;

    if (!token) {
      return NextResponse.json(
        { error: "Admin authentication is required." },
        { status: 401 }
      );
    }

    const meRes = await fetch(`${ADMIN_CONFIG.apiUrl}/auth/admin/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!meRes.ok) {
      return NextResponse.json(
        { error: "Invalid or expired admin session." },
        { status: 401 }
      );
    }

    const me = await meRes.json();
    const perms = (me?.user?.permissions || {}) as Record<string, boolean>;
    const scope = req.nextUrl.searchParams.get("scope") || "";

const FINANCE_ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

    const allowed =
      scope === "partners"
        ? Boolean(perms["partners.manage"])
        : scope === "finance"
        ? Boolean(perms["finance.manage"])
        : scope === "receipts"
        ? Boolean(perms["invoices.manage"] || perms["invoices.record_payment"])
        : Boolean(
            perms["partners.manage"] ||
              perms["content.create"] ||
              perms["content.publish"]
          );

    if (!allowed) {
      return NextResponse.json(
        { error: "Insufficient permissions to upload files." },
        { status: 403 }
      );
    }

    const formData = (await req.formData()) as any;
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No file provided" }, { status: 400 });
    }

    if (scope === "partners") {
      if (!PARTNER_ALLOWED_TYPES.has(file.type)) {
        return NextResponse.json(
          { error: "Logo must be PNG, JPG, SVG, or WEBP." },
          { status: 400 }
        );
      }
      if (file.size > 2 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Logo file size must be 2 MB or less." },
          { status: 400 }
        );
      }
    } else if (scope === "finance" || scope === "receipts") {
      if (!FINANCE_ALLOWED_TYPES.has(file.type)) {
        return NextResponse.json(
          { error: "Attachment must be PDF, PNG, JPG, or WEBP." },
          { status: 400 }
        );
      }
      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json(
          { error: "Attachment file size must be 5 MB or less." },
          { status: 400 }
        );
      }
    } else if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Invalid image or file exceeds 5 MB." },
        { status: 400 }
      );
    }

    const buffer = await file.arrayBuffer();
    const base64 = Buffer.from(buffer).toString("base64");
    const dataURI = `data:${file.type};base64,${base64}`;

    return NextResponse.json({ url: dataURI });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json({ error: "Upload failed" }, { status: 500 });
  }
}
