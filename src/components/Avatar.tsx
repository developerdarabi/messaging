export default function Avatar({ name, large = false }: { name: string; large?: boolean }) {
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('');
    const tones = ['sage', 'sand', 'lilac', 'blue'];
    const tone = tones[Array.from(name).reduce((sum, char) => sum + (char.codePointAt(0) ?? 0), 0) % tones.length];

    return <span aria-hidden="true" className={`avatar avatar--${tone}${large ? ' avatar--large' : ''}`}>{initials || '؟'}</span>;
}
