import React, { useState } from 'react';
import { useUser } from '../../../context/UserContext';
import useAutoDismissMessage from '../../../hooks/useAutoDismissMessage';
import { getPasswordIdentity, PASSWORD_HINT, PASSWORD_INPUT_MAX_LENGTH, sanitizePasswordInput, validateAccountPassword } from '../../../domain/passwordStrength';
import './styles.css';

const ChangePassword = () => {
  const { changePassword, user } = useUser();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [message, setMessage] = useState('');
  useAutoDismissMessage(message === 'Password updated successfully.' ? message : '', setMessage);
  const [loading, setLoading] = useState(false);
  const passwordError = form.next ? validateAccountPassword(form.next, getPasswordIdentity(user)) : '';

  const updateField = (event) => {
    const { name, value } = event.target;
    const safeValue = ['next', 'confirm'].includes(name) ? sanitizePasswordInput(value, form[name]) : value;
    if (safeValue !== value) return;
    setForm((prev) => ({ ...prev, [name]: safeValue }));
  };

  const submit = async (event) => {
    event.preventDefault();
    setMessage('');
    if (!form.current || !form.next || !form.confirm) {
      setMessage('All password fields are required.');
      return;
    }
    if (form.next !== form.confirm) {
      setMessage('New password and confirmation do not match.');
      return;
    }
    if (passwordError) {
      setMessage(passwordError);
      return;
    }
    try {
      setLoading(true);
      await changePassword(form.current, form.next);
      setMessage('Password updated successfully.');
      setForm({ current: '', next: '', confirm: '' });
    } catch (error) {
      setMessage(error.message || 'Unable to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-profile-form" onSubmit={submit}>
      <h3>Change Password</h3>
      <input maxLength={128} name="current" type="password" value={form.current} onChange={updateField} placeholder="Current password" />
      <input name="next" type="password" maxLength={PASSWORD_INPUT_MAX_LENGTH} autoComplete="new-password" value={form.next} onChange={updateField} placeholder="New password" aria-describedby="admin-password-guidance" />
      <p id="admin-password-guidance">{passwordError || PASSWORD_HINT}</p>
      <input name="confirm" type="password" maxLength={PASSWORD_INPUT_MAX_LENGTH} autoComplete="new-password" value={form.confirm} onChange={updateField} placeholder="Confirm password" />
      <button type="submit" disabled={loading}>{loading ? 'Updating...' : 'Update Password'}</button>
      {message && <p>{message}</p>}
    </form>
  );
};

export default ChangePassword;
