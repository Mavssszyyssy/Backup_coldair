import { ArrowLeft, EnvelopeSimple, Info, Key, LockKey, ShieldCheck } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { PASSWORD_HINT, PASSWORD_INPUT_MAX_LENGTH, validateAccountPassword } from '../../domain/passwordStrength';
import { EMAIL_FORMAT_MESSAGE, isValidEmailFormat } from '../../domain/emailPolicy';
import { apiRequest } from '../../config/api';
import { useUser } from '../../context/UserContext';
import { translateText } from '../../utils/customerI18n';
import BoutiqueAuthHeader from '../common/boutique/BoutiqueAuthHeader';
import BoutiqueAuthLayout from '../common/boutique/BoutiqueAuthLayout';
import BoutiqueBox from '../common/boutique/BoutiqueBox';
import BoutiqueButton from '../common/boutique/BoutiqueButton';
import BoutiqueInput from '../common/boutique/BoutiqueInput';
import BoutiqueStack from '../common/boutique/BoutiqueStack';
import BoutiqueText from '../common/boutique/BoutiqueText';
import { BQ_COLORS, BQ_SHADOWS } from '../common/boutique/BoutiqueTheme';

const SHARED_DEMO_EMAIL = 'lanlords2025@gmail.com';
const BARE_EMAIL_DOMAIN_PATTERN = /^[a-z0-9][a-z0-9.-]*\.(?:com|net|org|edu|gov|ph|co|io|app|dev|info|biz)$/i;
const ACCOUNT_LOGIN_ID_PATTERN = /^[a-z0-9._+-]{2,64}$/i;

function ForgotPassword() {
  const { currentLanguage } = useUser();
  const t = (value) => translateText(value, currentLanguage);
  const navigate = useNavigate();
  const location = useLocation();
  const initialEmail = useMemo(() => String(location.state?.email || ''), [location.state]);
  const channel = 'email';
  const [identifier, setIdentifier] = useState(initialEmail);
  const [accountLoginId, setAccountLoginId] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [step, setStep] = useState('request');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState('');
  const [loading, setLoading] = useState(false);
  const usesSharedDemoEmail = String(identifier || '').trim().toLowerCase() === SHARED_DEMO_EMAIL;

  const requestCode = async (event) => {
    event.preventDefault(); setError(''); setErrorField(''); setMessage('');
    const value = String(identifier || '').trim();
    if (!value) { setError('Enter your registered email address or unique account login ID.'); setErrorField('identifier'); return; }
    if ((value.includes('@') && !isValidEmailFormat(value)) || (!value.includes('@') && (BARE_EMAIL_DOMAIN_PATTERN.test(value) || !ACCOUNT_LOGIN_ID_PATTERN.test(value)))) {
      setError(value.includes('@') ? EMAIL_FORMAT_MESSAGE : BARE_EMAIL_DOMAIN_PATTERN.test(value) ? 'Enter a full email address with @, or use your account login ID.' : 'Account login IDs cannot contain spaces or unsupported characters.');
      setErrorField('identifier');
      return;
    }
    const selectedAccountLoginId = String(accountLoginId || '').trim().toLowerCase();
    if (usesSharedDemoEmail && !selectedAccountLoginId) {
      setError('Enter the unique login ID for the demo account you want to recover.');
      setErrorField('accountLoginId');
      return;
    }
    setLoading(true);
    try {
      const result = await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          identifier: value,
          ...(usesSharedDemoEmail ? { accountLoginId: selectedAccountLoginId } : {}),
        }),
      });
      setMessage(result.message || 'If the account details match, a verification code has been sent.');
      setCode('');
      setStep('verify');
    } catch (requestError) { setError(requestError.message || 'Unable to send a verification code.'); setErrorField(step === 'verify' ? '' : 'identifier'); } finally { setLoading(false); }
  };
  const passwordError = validateAccountPassword(password, [identifier, accountLoginId]);
  const resetPassword = async (event) => {
    event.preventDefault(); setError(''); setErrorField(''); setMessage('');
    if (!/^\d{6}$/.test(code.trim())) { setError('Enter the six-digit verification code.'); setErrorField('code'); return; }
    if (passwordError) { setError(passwordError); setErrorField('password'); return; }
    if (password !== confirmPassword) { setError('New password and confirmation do not match.'); setErrorField('confirmPassword'); return; }
    setLoading(true);
    try {
      const result = await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          channel,
          identifier: String(identifier).trim(),
          ...(usesSharedDemoEmail ? { accountLoginId: String(accountLoginId).trim().toLowerCase() } : {}),
          code: code.trim(),
          newPassword: password,
        }),
      });
      setMessage(result.message || 'Password reset successfully. You can now sign in.');
      setStep('complete');
    } catch (requestError) {
      const passwordFieldError = requestError.fieldErrors?.newPassword;
      const nextError = passwordFieldError || requestError.message || 'Unable to reset password.';
      setError(nextError);
      // The API can reject either the email code or a password rule. Keep
      // the visual error on the field that needs correction; never colour an
      // otherwise valid verification-code field red for a password problem.
      if (passwordFieldError || /password|character/i.test(nextError)) setErrorField('password');
      else if (/match/i.test(nextError)) setErrorField('confirmPassword');
      else if (/code|otp|verification|expired/i.test(nextError)) setErrorField('code');
    } finally { setLoading(false); }
  };
  const identifierLabel = t('Email or Account Login ID');

  return <BoutiqueAuthLayout centerForm>
    <button className="bq-login-back-btn" onClick={() => navigate('/login')} title={t('Back to Login')}><ArrowLeft size={20} weight="bold" /></button>
    <BoutiqueAuthHeader title={t(step === 'request' ? 'Reset Password' : step === 'verify' ? 'Verify & Reset Password' : 'Password Reset Complete')} subtitle={t(step === 'request' ? 'Use email verification to safely recover your account.' : step === 'verify' ? 'Enter the code sent by email and choose a new password.' : 'Your account is ready to use again.')} />
    {step === 'request' ? <BoutiqueStack tag="form" gap={22} onSubmit={requestCode} className="bq-fade-in">
      <BoutiqueInput maxLength={254} label={identifierLabel} icon={EnvelopeSimple} type="text" autoComplete="username" value={identifier} onChange={(event) => { setIdentifier(event.target.value); setError(''); setErrorField(''); }} placeholder="you@example.com or account.login" hint={t("The verification code is sent to the registered email address.")} status={errorField === 'identifier' ? 'error' : null} errorMessage={errorField === 'identifier' ? t(error) : ''} disabled={loading} />
      {usesSharedDemoEmail ? <BoutiqueInput maxLength={30} label={t("Demo Account Login ID")} icon={Key} type="text" autoComplete="username" value={accountLoginId} onChange={(event) => { setAccountLoginId(event.target.value); setError(''); setErrorField(''); }} placeholder="admin.cavite or tech.main" hint={t("Required because this demo inbox is shared by multiple accounts.")} status={errorField === 'accountLoginId' ? 'error' : null} errorMessage={errorField === 'accountLoginId' ? t(error) : ''} disabled={loading} /> : null}
      {message ? <RecoveryMessage message={t(message)} /> : null}<BoutiqueButton type="submit" loading={loading} fullWidth>{t("Send verification code")}</BoutiqueButton><RecoveryFooter navigate={navigate} t={t} />
    </BoutiqueStack> : null}
    {step === 'verify' ? <BoutiqueStack tag="form" gap={20} onSubmit={resetPassword} className="bq-fade-in"><BoutiqueBox padding="14px 16px" background={BQ_COLORS.bgAlt} style={{ borderRadius: '12px', border: `1px solid ${BQ_COLORS.border}` }}><BoutiqueText size="13px" weight={700} color={BQ_COLORS.inkMuted}>{t("Code destination:")} {identifier}</BoutiqueText>{usesSharedDemoEmail ? <BoutiqueText size="13px" weight={700} color={BQ_COLORS.inkMuted}>{t("Account:")} {accountLoginId}</BoutiqueText> : null}<button type="button" className="recovery-text-button" onClick={() => setStep('request')}>{t("Change recovery details")}</button></BoutiqueBox><BoutiqueInput label={t("Six-digit verification code")} icon={Key} inputMode="numeric" maxLength="6" value={code} onChange={(event) => { setCode(event.target.value.replace(/\D/g, '').slice(0, 6)); if (errorField === 'code') { setError(''); setErrorField(''); } }} placeholder="123456" status={errorField === 'code' ? 'error' : null} errorMessage={errorField === 'code' ? t(error) : ''} disabled={loading} /><BoutiqueInput label={t("New password")} icon={LockKey} type="password" autoComplete="new-password" value={password} maxLength={PASSWORD_INPUT_MAX_LENGTH} onChange={(event) => { setPassword(event.target.value); if (errorField === 'password') { setError(''); setErrorField(''); } }} hint={errorField === 'password' ? undefined : t(password && passwordError ? passwordError : PASSWORD_HINT)} status={errorField === 'password' ? 'error' : null} errorMessage={errorField === 'password' ? t(error) : ''} disabled={loading} /><BoutiqueInput label={t("Confirm new password")} icon={LockKey} type="password" autoComplete="new-password" value={confirmPassword} maxLength={PASSWORD_INPUT_MAX_LENGTH} onChange={(event) => { setConfirmPassword(event.target.value); if (errorField === 'confirmPassword') { setError(''); setErrorField(''); } }} status={errorField === 'confirmPassword' ? 'error' : confirmPassword && password === confirmPassword && !passwordError ? 'success' : null} errorMessage={errorField === 'confirmPassword' ? t(error) : ''} disabled={loading} />{error && !errorField ? <BoutiqueText size="13px" color={BQ_COLORS.danger} weight={700}>{t(error)}</BoutiqueText> : null}{message ? <RecoveryMessage message={t(message)} /> : null}<BoutiqueButton type="submit" loading={loading} fullWidth>{t("Reset password securely")}</BoutiqueButton><button type="button" className="recovery-resend" disabled={loading} onClick={() => requestCode({ preventDefault: () => {} })}>{t("Resend code")}</button></BoutiqueStack> : null}
    {step === 'complete' ? <BoutiqueStack gap={22} className="bq-fade-in"><BoutiqueBox padding="24px" background="#ecfdf5" align="center" style={{ borderRadius: '16px', border: '1px solid #10b98133', textAlign: 'center' }}><ShieldCheck size={34} weight="fill" style={{ color: '#059669' }} /><BoutiqueText variant="h2" color="#065f46" margin="12px 0 6px">{t("Recovery complete")}</BoutiqueText><BoutiqueText color="#047857" weight={600}>{t(message)}</BoutiqueText></BoutiqueBox><BoutiqueButton type="button" fullWidth onClick={() => navigate('/login', { replace: true })}>{t("Go to sign in")}</BoutiqueButton><BoutiqueText size="13px" color={BQ_COLORS.inkMuted} weight={600}>{t("Sign in using this account's unique login ID and new password.")}</BoutiqueText></BoutiqueStack> : null}
    <style dangerouslySetInnerHTML={{ __html: `.bq-login-back-btn{position:absolute;top:40px;left:40px;background:#fff;border:0;width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;color:${BQ_COLORS.ink};box-shadow:${BQ_SHADOWS.soft};z-index:100}.recovery-text-button{border:0;background:transparent;color:${BQ_COLORS.brand};font:inherit;font-size:12px;font-weight:800;cursor:pointer;padding:6px 0}.recovery-resend{align-self:center;min-width:180px;min-height:44px;padding:10px 18px;border:1px solid #d4d4d8;border-radius:999px;background:${BQ_COLORS.surface};color:${BQ_COLORS.ink};font:inherit;font-size:13px;font-weight:800;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease}.recovery-resend:hover:not(:disabled){background:${BQ_COLORS.bgAlt};border-color:${BQ_COLORS.ink};transform:translateY(-1px)}.recovery-resend:disabled{opacity:.5;cursor:not-allowed}.recovery-resend:focus-visible,.recovery-text-button:focus-visible{outline:3px solid rgba(37,99,235,.22);outline-offset:2px}.bq-signup-link{background:none;border:0;color:${BQ_COLORS.brand};font-weight:800;cursor:pointer;text-decoration:underline;padding:0 4px;font-size:15px}@media(max-width:1024px){.bq-login-back-btn{top:20px;left:20px;width:40px;height:40px}}` }} />
  </BoutiqueAuthLayout>;
}

const RecoveryMessage = ({ message }) => <BoutiqueBox padding="14px 16px" background="#ecfdf5" direction="row" align="center" gap={10} style={{ borderRadius: '12px', border: '1px solid #10b98133' }}><Info size={18} weight="bold" style={{ color: '#059669' }} /><BoutiqueText weight={600} size="13px" color="#059669">{message}</BoutiqueText></BoutiqueBox>;
const RecoveryFooter = ({ navigate, t }) => <BoutiqueBox align="center"><BoutiqueText color={BQ_COLORS.inkMuted} weight={500}>{t("Remembered your password?")}<button type="button" className="bq-signup-link" onClick={() => navigate('/login')}>{t("Sign In")}</button></BoutiqueText></BoutiqueBox>;

export default ForgotPassword;
