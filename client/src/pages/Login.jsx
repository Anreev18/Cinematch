import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const { login } = useAuth();
  const navigate = useNavigate();

  async function submit(e) {
    e.preventDefault();
    try {
      const data = await api.login(form);
      login(data);
      navigate("/home");
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="auth">
      <form className="panel" onSubmit={submit}>
        <h1>Welcome back</h1>
        {error && <p className="error">{error}</p>}
        <input type="email" placeholder="Email" value={form.email} onChange={e => setForm({...form, email:e.target.value})} />
        <input type="password" placeholder="Password" value={form.password} onChange={e => setForm({...form, password:e.target.value})} />
        <button className="button">Login</button>
        <p>New here? <Link to="/register">Create account</Link></p>
      </form>
    </main>
  );
}
