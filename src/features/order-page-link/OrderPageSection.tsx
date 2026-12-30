import { useAuth } from "../../contexts/AuthContext";
import { isOwner } from "../../shared/auth/roles";
import { pickupOrderPath } from "../online-pickup/guestPickupPaths";
import { guestAppBaseUrl } from "../tables/guestLink";
import { usePaymentReadiness } from "./hooks/usePaymentReadiness";
import OrderPageLink from "./OrderPageLink";
import OrderPageQrCode from "./OrderPageQrCode";
import PaymentReadinessNote from "./PaymentReadinessNote";

const OrderPageDetails = ({ slug, url }: { slug: string; url: string }) => {
  const readiness = usePaymentReadiness(slug, isOwner(useAuth().user));
  return (
    <div className="space-y-5">
      <PaymentReadinessNote readiness={readiness} />
      <div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
        <OrderPageLink url={url} />
        <OrderPageQrCode url={url} slug={slug} />
      </div>
    </div>
  );
};

/** The public page where guests order ahead: its link for the website and a QR code for the window. */
const OrderPageSection = () => {
  const baseUrl = guestAppBaseUrl();
  const slug = useAuth().restaurantSlug;

  const body = () => {
    if (!baseUrl) {
      return (
        <p className="text-sm font-semibold text-alert-ink">
          VITE_PLATE_VISTA_URL is not set. The link and QR code appear once it is configured.
        </p>
      );
    }
    if (!slug) {
      return <p className="text-sm text-ink-soft">Sign in again so we can load your restaurant link.</p>;
    }
    return <OrderPageDetails slug={slug} url={`${baseUrl}${pickupOrderPath(slug)}`} />;
  };

  return (
    <section
      aria-labelledby="order-page-title"
      className="mt-6 max-w-2xl rounded-xl bg-white p-5 ring-1 ring-ink/[0.07] md:p-6"
    >
      <h2 id="order-page-title" className="text-lg font-bold text-ink">
        Order page
      </h2>
      <p className="mb-4 text-sm text-ink-soft">Guests order and pay here, then collect at the counter.</p>
      {body()}
    </section>
  );
};

export default OrderPageSection;
