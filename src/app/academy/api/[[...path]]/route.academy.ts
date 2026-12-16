import { handleAcademyApi } from "@/lib/academy/http";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return handleAcademyApi(request);
}

export function POST(request: Request) {
  return handleAcademyApi(request);
}

export function PUT(request: Request) {
  return handleAcademyApi(request);
}

export function DELETE(request: Request) {
  return handleAcademyApi(request);
}
