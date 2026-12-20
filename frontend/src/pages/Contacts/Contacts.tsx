import "./contacts.scss";
import { api, ApiRequestError } from "../../api/client";
import {
  useState,
  type ChangeEvent,
  type FocusEvent,
  type FormEvent,
} from "react";
import { contactHref } from "../../siteContent/contentHelpers";
import { contactPage, MAP_EMBED_PREFIX } from "../../siteContent/pages/contactPage";
import PageLoading from "../../siteContent/PageLoading";
import { usePageContent } from "../../siteContent/usePageContent";

// The map, headings and contact details can be changed in the portal (Website Pages → Contact Us).
// The form stays the same; messages arrive in the portal's Website Messages.

type ContactField =
  | "firstname"
  | "lastname"
  | "phone"
  | "email"
  | "subject"
  | "message";
type ContactValues = Record<ContactField, string>;
type ContactErrors = Partial<Record<ContactField, string>>;

const initialValues: ContactValues = {
  firstname: "",
  lastname: "",
  phone: "",
  email: "",
  subject: "",
  message: "",
};

const fieldLabels: Record<ContactField, string> = {
  firstname: "First name",
  lastname: "Last name",
  phone: "Phone",
  email: "Email address",
  subject: "Subject",
  message: "Message",
};

const validateField = (field: ContactField, value: string) => {
  const trimmedValue = value.trim();

  if (!trimmedValue) return `${fieldLabels[field]} is required.`;
  if (
    (field === "firstname" || field === "lastname") &&
    trimmedValue.length < 2
  ) {
    return `${fieldLabels[field]} must be at least 2 characters.`;
  }
  if (field === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedValue)) {
    return "Enter a valid email address.";
  }
  if (field === "phone" && !/^\+?[\d\s().-]{7,20}$/.test(trimmedValue)) {
    return "Enter a valid phone number.";
  }
  if (field === "subject" && trimmedValue.length < 3) {
    return "Subject must be at least 3 characters.";
  }
  if (field === "message" && trimmedValue.length < 10) {
    return "Message must be at least 10 characters.";
  }

  return "";
};

const Contacts = () => {
  const [values, setValues] = useState<ContactValues>(initialValues);
  const [errors, setErrors] = useState<ContactErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<ContactField, boolean>>
  >({});
  const [submissionStatus, setSubmissionStatus] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const field = event.target.name as ContactField;
    const value = event.target.value;
    setValues((currentValues) => ({ ...currentValues, [field]: value }));
    if (touched[field]) {
      setErrors((currentErrors) => ({
        ...currentErrors,
        [field]: validateField(field, value),
      }));
    }
    setSubmissionStatus("");
  };

  const handleBlur = (
    event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const field = event.target.name as ContactField;
    setTouched((currentTouched) => ({ ...currentTouched, [field]: true }));
    setErrors((currentErrors) => ({
      ...currentErrors,
      [field]: validateField(field, event.target.value),
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors = Object.fromEntries(
      (Object.keys(initialValues) as ContactField[]).map((field) => [
        field,
        validateField(field, values[field]),
      ]),
    ) as ContactErrors;
    setTouched(
      Object.fromEntries(
        (Object.keys(initialValues) as ContactField[]).map((field) => [
          field,
          true,
        ]),
      ),
    );
    setErrors(nextErrors);

    if (Object.values(nextErrors).some(Boolean)) {
      setSubmissionStatus(
        "Please correct the highlighted fields and try again.",
      );
      return;
    }

    setIsSubmitting(true);
    setSubmissionStatus("");
    try {
      // Messages go to the school's backend; admins read them in the portal (Website Messages).
      const honeypot = new FormData(event.currentTarget).get("_gotcha");
      await api("/contact", {
        method: "POST",
        body: { ...values, _gotcha: honeypot ?? "" },
      });

      setValues(initialValues);
      setErrors({});
      setTouched({});
      setSubmissionStatus(
        "Thank you. Your message has been sent successfully.",
      );
    } catch (err) {
      // The server checks the form too; show its messages next to the fields.
      if (err instanceof ApiRequestError && err.details.length > 0) {
        setErrors(
          Object.fromEntries(err.details.map((detail) => [detail.field, detail.message])) as ContactErrors,
        );
        setSubmissionStatus("Please correct the highlighted fields and try again.");
      } else if (err instanceof ApiRequestError && err.status === 429) {
        setSubmissionStatus(err.message);
      } else {
        setSubmissionStatus(
          "We couldn’t send your message. Please try again or contact the school directly.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldError = (field: ContactField) => errors[field];

  const c = usePageContent(contactPage);
  if (!c) return <PageLoading />;
  // Only a Google Maps embed may go in the map frame.
  const mapUrl = c.mapUrl.startsWith(MAP_EMBED_PREFIX) ? c.mapUrl : contactPage.defaults.mapUrl;

  return (
    <div className="contacts-page">
      <div className="contacts-page__map">
        <iframe
          src={mapUrl}
          title="Map showing Petal Girls Senior School in Naivasha"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
      </div>

      <div className="container contacts-page__content">
        <header className="contacts-page__heading">
          <p className="contacts-page__eyebrow">{c.eyebrow}</p>
          <h2>{c.heading}</h2>
          <p>{c.intro}</p>
        </header>

        <div className="contact-layout">
          <section
            className="contact-card contact-form"
            aria-labelledby="contact-form-title"
          >
            <h3 id="contact-form-title">{c.formHeading}</h3>
            <p className="contact-form__note">{c.formNote}</p>
            <form onSubmit={handleSubmit} noValidate>
              <input
                className="contact-form__honeypot"
                type="text"
                name="_gotcha"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
              />
              <div className="contact-form__fields">
                <div className="contact-form__group">
                  <label htmlFor="contact-firstname">First name</label>
                  <input
                    autoComplete="given-name"
                    id="contact-firstname"
                    name="firstname"
                    value={values.firstname}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(fieldError("firstname"))}
                    aria-describedby="contact-firstname-error"
                    maxLength={80}
                    type="text"
                  />
                  <span
                    className="contact-form__error"
                    id="contact-firstname-error"
                    aria-live="polite"
                  >
                    {fieldError("firstname")}
                  </span>
                </div>
                <div className="contact-form__group">
                  <label htmlFor="contact-lastname">Last name</label>
                  <input
                    autoComplete="family-name"
                    id="contact-lastname"
                    name="lastname"
                    value={values.lastname}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(fieldError("lastname"))}
                    aria-describedby="contact-lastname-error"
                    maxLength={80}
                    type="text"
                  />
                  <span
                    className="contact-form__error"
                    id="contact-lastname-error"
                    aria-live="polite"
                  >
                    {fieldError("lastname")}
                  </span>
                </div>
                <div className="contact-form__group">
                  <label htmlFor="contact-phone">Phone</label>
                  <input
                    autoComplete="tel"
                    id="contact-phone"
                    name="phone"
                    value={values.phone}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(fieldError("phone"))}
                    aria-describedby="contact-phone-error"
                    maxLength={20}
                    type="tel"
                  />
                  <span
                    className="contact-form__error"
                    id="contact-phone-error"
                    aria-live="polite"
                  >
                    {fieldError("phone")}
                  </span>
                </div>
                <div className="contact-form__group">
                  <label htmlFor="contact-email">Email address</label>
                  <input
                    autoComplete="email"
                    id="contact-email"
                    name="email"
                    value={values.email}
                    onChange={handleChange}
                    onBlur={handleBlur}
                    aria-invalid={Boolean(fieldError("email"))}
                    aria-describedby="contact-email-error"
                    maxLength={254}
                    type="email"
                  />
                  <span
                    className="contact-form__error"
                    id="contact-email-error"
                    aria-live="polite"
                  >
                    {fieldError("email")}
                  </span>
                </div>
              </div>
              <div className="contact-form__group">
                <label htmlFor="contact-subject">Subject</label>
                <input
                  id="contact-subject"
                  name="subject"
                  value={values.subject}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={Boolean(fieldError("subject"))}
                  aria-describedby="contact-subject-error"
                  maxLength={120}
                  type="text"
                />
                <span
                  className="contact-form__error"
                  id="contact-subject-error"
                  aria-live="polite"
                >
                  {fieldError("subject")}
                </span>
              </div>
              <div className="contact-form__group">
                <label htmlFor="contact-message">Your message</label>
                <textarea
                  id="contact-message"
                  name="message"
                  value={values.message}
                  onChange={handleChange}
                  onBlur={handleBlur}
                  aria-invalid={Boolean(fieldError("message"))}
                  aria-describedby="contact-message-error"
                  maxLength={5000}
                  rows={7}
                />
                <span
                  className="contact-form__error"
                  id="contact-message-error"
                  aria-live="polite"
                >
                  {fieldError("message")}
                </span>
              </div>
              <p
                className="contact-form__status"
                role="status"
                aria-live="polite"
              >
                {submissionStatus}
              </p>
              <button
                className="contact-form__submit"
                type="submit"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Sending…" : "Send Message"}
              </button>
            </form>
          </section>

          <section
            className="contact-card contact-details"
            aria-labelledby="contact-details-title"
          >
            <h3 id="contact-details-title">{c.detailsHeading}</h3>
            <address>
              {c.details.map(({ label, value }, i) => {
                const href = contactHref(value);
                return (
                  <div className="contact-details__item" key={i}>
                    <h4>{label}</h4>
                    {href ? <a href={href}>{value}</a> : <p>{value}</p>}
                  </div>
                );
              })}
            </address>
          </section>
        </div>
      </div>
    </div>
  );
};

export default Contacts;
