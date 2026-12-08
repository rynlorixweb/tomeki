import { languageInfo, titleLanguages, type Title } from "@/lib/library-types";
import english from "@/assets/flags/gb.svg";
import japanese from "@/assets/flags/jp.svg";
import chinese from "@/assets/flags/cn.svg";
import korean from "@/assets/flags/kr.svg";
import spanish from "@/assets/flags/es.svg";
import mexicanSpanish from "@/assets/flags/mx.svg";

// Local Twemoji artwork; attribution and license are in src/assets/flags/README.md.
const flags = new Map([
  ["🇬🇧", english],
  ["🇯🇵", japanese],
  ["🇨🇳", chinese],
  ["🇰🇷", korean],
  ["🇪🇸", spanish],
  ["🇲🇽", mexicanSpanish],
]);

export function LanguageFlag({
  language,
  fallback,
  id,
}: {
  language?: string | undefined;
  fallback?: string | undefined;
  id?: string | undefined;
}) {
  const { code, name, flag } = languageInfo(language, fallback);
  const src = flag && flags.get(flag);
  return src ? (
    <img
      id={id}
      className="language-flag"
      src={src}
      alt={name}
      title={name}
      width={15}
      height={15}
    />
  ) : (
    <span id={id} className="language-code" title={name}>
      {code.toUpperCase()}
    </span>
  );
}

/** Display available translations, without repeating the same flag. */
export function TitleLanguageFlags({title}:{title:Title}) {
 const languages=titleLanguages(title);
 return <span className="language-flags" aria-label={languages.map(code=>languageInfo(code).name).join(", ")}>{languages.map(code=><LanguageFlag key={code} language={code}/>)}</span>;
}
