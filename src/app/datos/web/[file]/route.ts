import { longPeriodJson, longPeriodParams } from "../../long-period";

export const dynamicParams = false;

export function generateStaticParams() {
  return longPeriodParams();
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  return longPeriodJson(file, ["web", "hackernews"]);
}
