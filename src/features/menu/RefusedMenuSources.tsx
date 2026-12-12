/** The files the owner chose that the menu import cannot take, each with the reason. */
const RefusedMenuSources = ({ reasons }: { reasons: string[] }) => (
  <div role="alert" className="mt-2 text-sm text-alert-ink">
    <p className="font-semibold">Nothing was uploaded. Remove or change these files and choose again:</p>
    <ul aria-label="Files that cannot be imported" className="mt-1 list-disc pl-5">
      {reasons.map((reason, index) => (
        <li key={`${index}-${reason}`}>{reason}</li>
      ))}
    </ul>
  </div>
);

export default RefusedMenuSources;
