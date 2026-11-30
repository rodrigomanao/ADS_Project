import type { CoreResult, NetworkLine } from "../lib/core-api";
import { AvailableLines } from "./AvailableLines";

type Props = {
  result: CoreResult<NetworkLine[]>;
};

export function HomePageContent({ result }: Props) {
  return <AvailableLines result={result} />;
}
