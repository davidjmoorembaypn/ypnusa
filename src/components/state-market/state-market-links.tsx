import Link from "next/link";
import { INDEXABLE_STATE_MARKETS, stateMarketPath } from "@/lib/state-markets";

/** Every state hub that is in search results, A to Z. */
export function StateMarketIndex() {
  return (
    <ul className="grid grid-cols-2 gap-x-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
      {INDEXABLE_STATE_MARKETS.map((s) => (
        <li key={s.code}>
          <Link href={stateMarketPath(s)} prefetch={false} className="inline-flex min-h-11 items-center font-medium text-violet-700 hover:underline">
            {s.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
