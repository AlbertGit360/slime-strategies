// Attribution required next to every data set from the CoinGecko API.
// Wording and link follow the CoinGecko attribution guide: https://brand.coingecko.com/resources/attribution-guide
export function CoinGeckoAttribution({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-zinc-500 ${className}`}>
      Data by{" "}
      <a
        href="https://www.coingecko.com/en/api/?utm_source=slime-strategies&utm_medium=referral"
        target="_blank"
        rel="noopener noreferrer"
        className="underline"
      >
        CoinGecko API
      </a>
    </p>
  );
}
