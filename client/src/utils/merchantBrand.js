const MERCHANT_BRANDS = [
  { rx: /\b(swiggy|instamart)\b/i, name: 'Swiggy', abbr: 'SW', bg: '#fc8019', fg: '#ffffff' },
  { rx: /\b(zomato|feeding india)\b/i, name: 'Zomato', abbr: 'ZM', bg: '#e23744', fg: '#ffffff' },
  { rx: /\b(uber)\b/i, name: 'Uber', abbr: 'UB', bg: '#18181b', fg: '#ffffff' },
  { rx: /\b(ola|olacabs)\b/i, name: 'Ola', abbr: 'OL', bg: '#111827', fg: '#a3e635' },
  { rx: /\b(rapido)\b/i, name: 'Rapido', abbr: 'RP', bg: '#facc15', fg: '#111827' },
  { rx: /\b(amazon|amzn)\b/i, name: 'Amazon', abbr: 'AM', bg: '#232f3e', fg: '#ff9900' },
  { rx: /\b(flipkart)\b/i, name: 'Flipkart', abbr: 'FK', bg: '#2874f0', fg: '#ffe500' },
  { rx: /\b(myntra)\b/i, name: 'Myntra', abbr: 'MY', bg: '#ff3f6c', fg: '#ffffff' },
  { rx: /\b(netflix)\b/i, name: 'Netflix', abbr: 'NF', bg: '#e50914', fg: '#ffffff' },
  { rx: /\b(spotify)\b/i, name: 'Spotify', abbr: 'SP', bg: '#1db954', fg: '#ffffff' },
  { rx: /\b(prime|amazon prime)\b/i, name: 'Prime', abbr: 'PR', bg: '#00a8e1', fg: '#ffffff' },
  { rx: /\b(youtube|yt music)\b/i, name: 'YouTube', abbr: 'YT', bg: '#ff0000', fg: '#ffffff' },
  { rx: /\b(jio|jiofiber)\b/i, name: 'Jio', abbr: 'JIO', bg: '#0f3cc9', fg: '#ffffff' },
  { rx: /\b(airtel)\b/i, name: 'Airtel', abbr: 'AR', bg: '#e40000', fg: '#ffffff' },
  { rx: /\b(irctc|railway)\b/i, name: 'IRCTC', abbr: 'IR', bg: '#213d77', fg: '#ffffff' },
  { rx: /\b(indigo|6e)\b/i, name: 'IndiGo', abbr: '6E', bg: '#001b94', fg: '#ffffff' },
  { rx: /\b(blinkit|grofers)\b/i, name: 'Blinkit', abbr: 'BL', bg: '#f8cb46', fg: '#111827' },
  { rx: /\b(zepto)\b/i, name: 'Zepto', abbr: 'ZP', bg: '#5a189a', fg: '#ffffff' },
  { rx: /\b(bigbasket)\b/i, name: 'BigBasket', abbr: 'BB', bg: '#689f38', fg: '#ffffff' },
  { rx: /\b(dmart)\b/i, name: 'DMart', abbr: 'DM', bg: '#006a4e', fg: '#fde047' },
  { rx: /\b(bookmyshow|pvr|inox)\b/i, name: 'Cinema', abbr: 'BM', bg: '#dc2626', fg: '#ffffff' },
  { rx: /\b(starbucks|third wave|blue tokai)\b/i, name: 'Cafe', abbr: 'CF', bg: '#00704a', fg: '#ffffff' },
  { rx: /\b(shell|hpcl|iocl|indian oil|bpcl)\b/i, name: 'Fuel', abbr: 'FL', bg: '#d97706', fg: '#ffffff' },
  { rx: /\b(apollo|pharmeasy|1mg|medplus)\b/i, name: 'Health', abbr: 'RX', bg: '#0284c7', fg: '#ffffff' },
  { rx: /\b(groww|zerodha|kite|sip)\b/i, name: 'Invest', abbr: 'GR', bg: '#00d09c', fg: '#064e3b' },
  { rx: /\b(udemy|coursera)\b/i, name: 'Learn', abbr: 'ED', bg: '#6366f1', fg: '#ffffff' },
  { rx: /\b(apple|icloud|app store)\b/i, name: 'Apple', abbr: 'AP', bg: '#27272a', fg: '#ffffff' },
  { rx: /\b(google|play store|gpay)\b/i, name: 'Google', abbr: 'GG', bg: '#1a73e8', fg: '#ffffff' },
  { rx: /\b(barbeque|mcdonald|kfc|domino|pizza hut)\b/i, name: 'Dine', abbr: 'DN', bg: '#c2410c', fg: '#ffffff' },
];

export function matchMerchantBrand(tx) {
  const haystack = `${tx?.merchant || ''} ${tx?.title || ''}`.trim();
  if (!haystack) return null;
  for (const brand of MERCHANT_BRANDS) {
    if (brand.rx.test(haystack)) {
      return brand;
    }
  }
  return null;
}
