// Small JSON reader/writer for the server's dynamic answers.
// Objects -> Dictionary<string, object>, arrays -> List<object>, numbers -> double,
// plus string, bool and null. J is a null-safe accessor over that tree.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Text;

namespace Zuvo
{
    public static class Json
    {
        public static object Parse(string s)
        {
            if (string.IsNullOrEmpty(s)) return null;
            int i = 0;
            object v = Value(s, ref i);
            return v;
        }

        static void Ws(string s, ref int i) { while (i < s.Length && char.IsWhiteSpace(s[i])) i++; }

        static object Value(string s, ref int i)
        {
            Ws(s, ref i);
            if (i >= s.Length) return null;
            char c = s[i];
            if (c == '{')
            {
                var d = new Dictionary<string, object>();
                i++; Ws(s, ref i);
                if (i < s.Length && s[i] == '}') { i++; return d; }
                while (i < s.Length)
                {
                    Ws(s, ref i);
                    string k = Str(s, ref i);
                    Ws(s, ref i); i++; // ':'
                    d[k] = Value(s, ref i);
                    Ws(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    i++; break; // '}'
                }
                return d;
            }
            if (c == '[')
            {
                var l = new List<object>();
                i++; Ws(s, ref i);
                if (i < s.Length && s[i] == ']') { i++; return l; }
                while (i < s.Length)
                {
                    l.Add(Value(s, ref i));
                    Ws(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    i++; break; // ']'
                }
                return l;
            }
            if (c == '"') return Str(s, ref i);
            if (c == 't') { i += 4; return true; }
            if (c == 'f') { i += 5; return false; }
            if (c == 'n') { i += 4; return null; }
            int st = i;
            while (i < s.Length && "+-0123456789.eE".IndexOf(s[i]) >= 0) i++;
            double.TryParse(s.Substring(st, i - st), NumberStyles.Float, CultureInfo.InvariantCulture, out double num);
            return num;
        }

        static string Str(string s, ref int i)
        {
            var sb = new StringBuilder();
            i++; // opening quote
            while (i < s.Length)
            {
                char c = s[i++];
                if (c == '"') break;
                if (c != '\\') { sb.Append(c); continue; }
                char e = s[i++];
                switch (e)
                {
                    case 'n': sb.Append('\n'); break;
                    case 't': sb.Append('\t'); break;
                    case 'r': sb.Append('\r'); break;
                    case 'b': sb.Append('\b'); break;
                    case 'f': sb.Append('\f'); break;
                    case 'u':
                        sb.Append((char)Convert.ToInt32(s.Substring(i, 4), 16));
                        i += 4; break;
                    default: sb.Append(e); break;
                }
            }
            return sb.ToString();
        }

        public static string Write(object v)
        {
            var sb = new StringBuilder();
            W(sb, v);
            return sb.ToString();
        }

        static void W(StringBuilder sb, object v)
        {
            switch (v)
            {
                case null: sb.Append("null"); break;
                case string s: Q(sb, s); break;
                case bool b: sb.Append(b ? "true" : "false"); break;
                case J j: W(sb, j.Raw); break;
                case IDictionary d:
                    sb.Append('{');
                    bool first = true;
                    foreach (DictionaryEntry e in d)
                    {
                        if (!first) sb.Append(',');
                        first = false;
                        Q(sb, e.Key.ToString()); sb.Append(':'); W(sb, e.Value);
                    }
                    sb.Append('}');
                    break;
                case IEnumerable l:
                    sb.Append('[');
                    bool f2 = true;
                    foreach (object o in l) { if (!f2) sb.Append(','); f2 = false; W(sb, o); }
                    sb.Append(']');
                    break;
                case float f: sb.Append(f.ToString("R", CultureInfo.InvariantCulture)); break;
                case double d2: sb.Append(d2.ToString("R", CultureInfo.InvariantCulture)); break;
                case IFormattable n: sb.Append(n.ToString(null, CultureInfo.InvariantCulture)); break;
                default: Q(sb, v.ToString()); break;
            }
        }

        static void Q(StringBuilder sb, string s)
        {
            sb.Append('"');
            foreach (char c in s)
            {
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20) sb.Append("\\u").Append(((int)c).ToString("x4"));
                        else sb.Append(c);
                        break;
                }
            }
            sb.Append('"');
        }
    }

    /// Null-safe view over a parsed JSON value: j["a"][0].Int, j["name"].Str ...
    public readonly struct J
    {
        public readonly object Raw;
        public J(object raw) { Raw = raw is J j ? j.Raw : raw; }
        public static J Of(string json) => new J(Json.Parse(json));

        public J this[string key] =>
            Raw is Dictionary<string, object> d && d.TryGetValue(key, out object v) ? new J(v) : default;
        public J this[int idx] =>
            Raw is List<object> l && idx >= 0 && idx < l.Count ? new J(l[idx]) : default;

        public bool IsNull => Raw == null;
        public bool IsArray => Raw is List<object>;
        public bool IsObject => Raw is Dictionary<string, object>;
        public bool Has(string key) => Raw is Dictionary<string, object> d && d.ContainsKey(key);
        public int Count => Raw is List<object> l ? l.Count : Raw is Dictionary<string, object> d ? d.Count : 0;

        public double Num => Raw is double d ? d : Raw is bool b ? (b ? 1 : 0) : Raw is string s && double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out double p) ? p : 0;
        public int Int => (int)Math.Round(Num);
        public long Long => (long)Math.Round(Num);
        public float Float => (float)Num;
        public bool Bool => Raw is bool b ? b : Raw is double d ? d != 0 : Raw != null && !(Raw is string s && s.Length == 0);
        public string Str => Raw == null ? "" : Raw is string s ? s : Raw is double d ? d.ToString(CultureInfo.InvariantCulture) : Raw.ToString();

        public IEnumerable<J> Items
        {
            get { if (Raw is List<object> l) foreach (object o in l) yield return new J(o); }
        }
        public IEnumerable<KeyValuePair<string, J>> Fields
        {
            get
            {
                if (Raw is Dictionary<string, object> d)
                    foreach (var kv in d) yield return new KeyValuePair<string, J>(kv.Key, new J(kv.Value));
            }
        }
        public override string ToString() => Json.Write(Raw);
    }
}
