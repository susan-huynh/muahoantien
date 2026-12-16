/** Keep the original TikTok keys so existing wallet credits are updated in place. */
export function walletOrderKey(marketplaceOrderKey: string) {
  return marketplaceOrderKey.startsWith("tiktok:") ? marketplaceOrderKey.slice("tiktok:".length) : marketplaceOrderKey;
}
