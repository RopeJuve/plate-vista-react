/** The number to read out to the guest, as large as the screen allows. */
const PickupNumber = ({ number }: { number: number }) => (
  <div role="status" aria-label={`Pickup number ${number}`} className="text-center">
    <p className="text-lg font-extrabold uppercase leading-none">Pickup</p>
    <p
      className="text-[clamp(7rem,38vw,13rem)] font-black leading-[0.9] tracking-[-0.03em]"
      style={{ fontVariationSettings: '"wdth" 78' }}
    >
      {number}
    </p>
  </div>
);

export default PickupNumber;
