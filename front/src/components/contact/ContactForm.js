import SearchableSelect from "../common/SearchableSelect";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../../config/api";
import { useUser } from "../../context/UserContext";
import { validateEmailForSubmission } from "../../domain/emailPolicy";
import { sanitizeUnsupportedTextInput } from "../../domain/textFieldValidation";
import { sanitizePhoneFieldInput } from "../../utils/phMobileValidation";
import {
  countInquiryWords, validateContactInquiry, validateContactName, validateContactPhone, CONTACT_NAME_MAX_CHARACTERS,
  MESSAGE_MAX_CHARACTERS, MESSAGE_MAX_WORDS, SUBJECT_MAX_CHARACTERS, SUBJECT_MAX_WORDS,
} from "../../domain/contactInquiryValidation";
import { translateText } from "../../utils/customerI18n";

const CATEGORY_OPTIONS = [
  { value: "general", label: "General question" },
  { value: "product", label: "Product question" },
  { value: "order", label: "Help with an order" },
  { value: "other", label: "Other concern" },
];

const makeRequestKey = () =>
  window.crypto?.randomUUID?.() || `contact-${Date.now()}-${Math.random().toString(36).slice(2)}`;

const getName = (user = {}) =>
  user.name || `${user.name_first || ""} ${user.name_last || ""}`.trim();

function ContactForm() {
  const { user, currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const requestKey = useRef(makeRequestKey());
  const submissionInFlight = useRef(false);
  const [formData, setFormData] = useState({
    name: getName(user), email: user?.email || "", phone: user?.phone || "",
    category: "general", subject: "", message: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [inputErrors, setInputErrors] = useState({});
  const [confirmation, setConfirmation] = useState(null);
  const subjectWords = countInquiryWords(formData.subject);
  const messageWords = countInquiryWords(formData.message);
  const countLabel = (words, wordLimit, characters, characterLimit) =>
    `${words}/${wordLimit} ${t("words")} · ${characters}/${characterLimit} ${t("characters")}`;

  useEffect(() => {
    setFormData((current) => ({
      ...current,
      name: current.name || getName(user),
      email: current.email || user?.email || "",
      phone: current.phone || user?.phone || "",
    }));
  }, [user]);

  const update = (field, value) => {
    if (field === "name" && sanitizeUnsupportedTextInput(value, formData.name) !== value) {
      setInputErrors((previous) => ({ ...previous, name: "Emojis and unsupported characters are not allowed here." }));
      return;
    }
    if (field === "phone" && sanitizePhoneFieldInput(value, formData.phone) !== value) {
      setInputErrors((previous) => ({ ...previous, [field]: "Phone number may contain digits and phone formatting characters only." }));
      return;
    }
    if (["subject", "message"].includes(field) && sanitizeUnsupportedTextInput(value, formData[field], { multiline: field === "message" }) !== value) {
      setInputErrors((previous) => ({ ...previous, [field]: "Emojis and unsupported characters are not allowed here." }));
      return;
    }
    setInputErrors((previous) => ({ ...previous, [field]: "" }));
    setError("");
    setConfirmation(null);
    setFormData((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submissionInFlight.current) return;
    setError("");
    setConfirmation(null);
    const inputError = Object.values(inputErrors).find(Boolean);
    if (inputError) {
      setError(inputError);
      return;
    }
    const inquiryError = validateContactInquiry(formData) || validateContactName(formData.name) || validateContactPhone(formData.phone);
    if (inquiryError) {
      setError(inquiryError);
      return;
    }
    submissionInFlight.current = true;
    setSubmitting(true);
    try {
      const emailValidationError = await validateEmailForSubmission(formData.email);
      if (emailValidationError) {
        setError(emailValidationError);
        return;
      }
      const result = await apiRequest("/contact-messages", {
        method: "POST",
        headers: { "Idempotency-Key": requestKey.current },
        body: JSON.stringify({ ...formData, customerName: formData.name, source: "web" }),
      });
      setConfirmation(result.message);
      setFormData((current) => ({ ...current, category: "general", subject: "", message: "" }));
      requestKey.current = makeRequestKey();
    } catch (requestError) {
      setError(requestError.message || "Your message could not be sent. Please try again.");
    } finally {
      submissionInFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <section className="form-section" id="contact-message-form" aria-labelledby="contact-form-heading">
      <div className="contact-section-heading">
        <span className="contact-section-eyebrow">{t("Customer support")}</span>
        <h2 id="contact-form-heading">{t("Send Us a Message")}</h2>
        <p>{t("Your message will be routed to the correct branch team and can also be reviewed by SuperAdmin.")}</p>
      </div>
      <div className="contact-mobile-service-note">
        {t("Maintenance, repair, cleaning, installation-support, and warranty requests must be submitted in the AeroPulse Mobile App. Messages sent here do not create service appointments.")}
        <a href="/services"> {t("View mobile service instructions.")}</a>
      </div>
      {confirmation ? (
        <div className="contact-form-notice contact-form-notice--success" role="status">
          <strong>{t("Message sent successfully.")}</strong>
          <span>{t("Keep reference")} <b>{confirmation.ticketCode}</b>. {t("We will notify you when our team replies.")}</span>
        </div>
      ) : null}
      {error ? <div className="contact-form-notice contact-form-notice--error" role="alert">{t(error)}</div> : null}
      <form className="contact-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="contact-name">{t("Your Name")} *</label>
            <input id="contact-name" type="text" value={formData.name} onChange={(event) => update("name", event.target.value)} maxLength={CONTACT_NAME_MAX_CHARACTERS} disabled={submitting} required aria-invalid={Boolean(inputErrors.name) || undefined} />
            {inputErrors.name ? <small className="contact-field-error" role="alert">{t(inputErrors.name)}</small> : null}
          </div>
          <div className="form-group">
            <label htmlFor="contact-email">{t("Email Address")} *</label>
            <input id="contact-email" type="email" value={formData.email} onChange={(event) => update("email", event.target.value)} maxLength={180} disabled={submitting} required />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="contact-phone">{t("Phone Number")}</label>
            <input id="contact-phone" type="tel" placeholder="09XX XXX XXXX" value={formData.phone} onChange={(event) => update("phone", event.target.value)} maxLength={30} disabled={submitting} />
            {inputErrors.phone ? <small className="contact-field-error" role="alert">{t(inputErrors.phone)}</small> : null}
          </div>
          <div className="form-group">
            <label htmlFor="contact-category">{t("What can we help with?")} *</label>
            <SearchableSelect id="contact-category" value={formData.category} onChange={(event) => update("category", event.target.value)} disabled={submitting} required>
              {CATEGORY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{t(option.label)}</option>)}
            </SearchableSelect>
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="contact-subject">{t("Subject")} *</label>
          <input id="contact-subject" type="text" placeholder={t("Briefly describe what you need")} value={formData.subject} onChange={(event) => update("subject", event.target.value)} maxLength={SUBJECT_MAX_CHARACTERS} disabled={submitting} aria-describedby="contact-subject-count" aria-invalid={subjectWords > SUBJECT_MAX_WORDS || undefined} required />
          <small id="contact-subject-count" className="contact-character-count">{countLabel(subjectWords, SUBJECT_MAX_WORDS, formData.subject.length, SUBJECT_MAX_CHARACTERS)}</small>
          {inputErrors.subject ? <small className="contact-field-error" role="alert">{t(inputErrors.subject)}</small> : null}
        </div>
        <div className="form-group">
          <label htmlFor="contact-message">{t("Message")} *</label>
          <textarea id="contact-message" rows="5" placeholder={t("Include any order number, AC model, or other details that will help us assist you.")} value={formData.message} onChange={(event) => update("message", event.target.value)} maxLength={MESSAGE_MAX_CHARACTERS} disabled={submitting} aria-describedby="contact-message-count" aria-invalid={messageWords > MESSAGE_MAX_WORDS || undefined} required />
          <small id="contact-message-count" className="contact-character-count">{countLabel(messageWords, MESSAGE_MAX_WORDS, formData.message.length, MESSAGE_MAX_CHARACTERS)}</small>
          {inputErrors.message ? <small className="contact-field-error" role="alert">{t(inputErrors.message)}</small> : null}
        </div>
        <button type="submit" className="submit-btn" disabled={submitting}>{t(submitting ? "Sending…" : "Send to Support")}</button>
      </form>
    </section>
  );
}

export default ContactForm;
