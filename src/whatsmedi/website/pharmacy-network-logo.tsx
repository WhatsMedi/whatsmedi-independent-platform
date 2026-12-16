import Image from 'next/image'
import { PHARMACY_NETWORK_BRAND } from './pharmacy-network-brand'

export function PharmacyNetworkLogo() {
  return <div className="inline-flex max-w-full rounded-lg bg-white p-2">
    <Image src={PHARMACY_NETWORK_BRAND.horizontal} alt={PHARMACY_NETWORK_BRAND.alt}
      width={PHARMACY_NETWORK_BRAND.width} height={PHARMACY_NETWORK_BRAND.height}
      className="h-auto w-full max-w-[300px] object-contain" />
  </div>
}
