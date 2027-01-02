/** Where the payment fields will be, while they load. */
const PaymentPlaceholder = () => (
  <div className="space-y-4" aria-hidden="true">
    {["w-12", "w-24", "w-20"].map((width) => (
      <div key={width}>
        <div className={`h-3.5 rounded-sm bg-paper-deep ${width}`} />
        <div className="mt-2 h-11 rounded-md border border-paper-line bg-white/60" />
      </div>
    ))}
  </div>
);

export default PaymentPlaceholder;
