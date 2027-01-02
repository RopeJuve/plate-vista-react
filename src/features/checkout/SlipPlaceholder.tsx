import { Chit } from "../../Components/rail";

/** The slip before it is printed. */
const SlipPlaceholder = () => (
  <div aria-hidden="true">
    <Chit lift="paper" innerClassName="bg-white px-5 pt-5">
      <div className="mx-auto h-5 w-32 rounded-sm bg-paper-deep" />
      <div className="perf mt-9" />
      <div className="space-y-4 py-4">
        <div className="h-4 w-3/4 rounded-sm bg-paper-deep" />
        <div className="h-4 w-1/2 rounded-sm bg-paper-deep" />
      </div>
      <div className="perf mb-3" />
      <div className="h-8 rounded-sm bg-paper-deep" />
    </Chit>
  </div>
);

export default SlipPlaceholder;
