import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import '../adminShared.css';
import './styles.css';
import { validatePersonName } from '../../../domain/personNameValidation';
import { sanitizePasswordInput, validateAccountPassword } from '../../../domain/passwordStrength';

const AdminRegister = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });

  const update = (event) => {
    const { name } = event.target;
    const value = name === 'password'
      ? sanitizePasswordInput(event.target.value, form.password)
      : event.target.value;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const submit = (event) => {
    event.preventDefault();
    if (validatePersonName(form.name, 'Name') || !form.email.trim() || validateAccountPassword(form.password)) return;
    navigate('/admin/dashboard');
  };

  return (
    <form className="admin-form admin-auth" onSubmit={submit}>
      <h2>Admin Register</h2>
      <input maxLength={41} name="name" placeholder="Full name" value={form.name} onChange={update} />
      <input maxLength={254} name="email" type="email" placeholder="Email" value={form.email} onChange={update} />
      <input maxLength={128} name="password" type="password" autoComplete="new-password" placeholder="Password" value={form.password} onChange={update} />
      <button type="submit">Create Account</button>
    </form>
  );
};

export default AdminRegister;
