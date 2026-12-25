import {
  CartridgeIcon,
  CheckIcon,
  ConsoleIcon,
  FactoryIcon,
  StepIcon,
  TradeIcon,
} from './Icons';
import { END_LABEL, SIMULATION_YEARS } from '../sim/time';
import { ModalShell } from './ModalShell';

interface ManagementTutorialProps {
  onClose: () => void;
}

export function ManagementTutorial({ onClose }: ManagementTutorialProps) {
  return (
    <ModalShell
      eyebrow="PRESIDENT'S HANDBOOK"
      title="社長のための経営指南"
      subtitle="はじめに覚えることは4つだけ。細かい数字は、経営会議の表示を見ながら覚えていこう。"
      onClose={onClose}
      wide
      footer={
        <div className="mg-footer">
          <span className="mg-footer__note">
            この指南は、画面上部の「？」アイコンからいつでも開ける。
          </span>
          <div className="mg-footer__buttons">
            <button type="button" className="button button--primary" onClick={onClose}>
              <CheckIcon />
              <span>これで経営を始める</span>
            </button>
          </div>
        </div>
      }
    >
      <div className="tutorial">
        <div className="tutorial-quick">
          <div className="eyebrow">FIRST THREE MOVES</div>
          <ol>
            <li>
              <span>1</span>
              <div>
                <strong>新作ソフトを企画する</strong>
                <p>ジャンル・規模・販売ハードのほか、担当ライン、初回プレス、海外市場ごとの現地化を決める。得意ジャンルと続編IPは当たりやすい。</p>
              </div>
            </li>
            <li>
              <span>2</span>
              <div>
                <strong>海外販路と生産を確認する</strong>
                <p>海外市場の状況と流行ジャンルを見て、販路・為替ヘッジ・生産計画を「経営会議」の行動から設定する。</p>
              </div>
            </li>
            <li>
              <span>3</span>
              <div>
                <strong>翌月を実行する</strong>
                <p>計画は3つまで。実行すると開発・発売・販売・決算が自動で進み、結果が翌月に返ってくる。年末商戦の前に計画を整えたい。</p>
              </div>
            </li>
          </ol>
        </div>

        <div className="tutorial-grid">
          <article className="tutorial-card">
            <div className="tutorial-card__top">
              <span className="tutorial-card__icon"><CartridgeIcon /></span>
              <span>01</span>
            </div>
            <h3>ソフトを作って売る</h3>
            <p>
              新作は開発に時間がかかり、開発中は担当ラインの固定費が通常の1.2倍になる。開発ラインの得意ジャンルと熟練度が品質を左右し、開発実績で熟練度が上がる。
              品質は発売まで分からないが、企画時に予想レビューを確認できる。初回プレスは基本自分で決め、自動も選べる。
              自社の新作が100万本を超えると、ブランドと続編の力が強くなる。
            </p>
          </article>

          <article className="tutorial-card">
            <div className="tutorial-card__top">
              <span className="tutorial-card__icon"><ConsoleIcon /></span>
              <span>02</span>
            </div>
            <h3>ハードで勝負する</h3>
            <p>
              ハード開発ラインを開設すると、自社ハードを設計できる。生産ラインを月産1万台・3万台・10万台から選んで割り当て、固定生産と在庫を管理する。記録メディアはROMカートリッジからCD-ROM、DVD-ROMへと解禁され、部品、生産・調達、地域ロック、価格、ライセンス料を決める。
              初参入時は看板ソフトと協力会社のタイトルが同時に動き出す。競合の新機種には、18か月前から開発参加の案内が届く。
            </p>
          </article>

          <article className="tutorial-card">
            <div className="tutorial-card__top">
              <span className="tutorial-card__icon"><TradeIcon /></span>
              <span>03</span>
            </div>
            <h3>海外で売り方を変える</h3>
            <p>
              海外市場は「直輸出・現地代理店・現地子会社・OEM供給・販売停止」から選ぶ。
              市場ごとの普及台数、売れ筋、流行ジャンル、来月の季節需要を確認し、タイトルごとに現地化して売るか、そのまま輸出するか、売らないかを決める。関税、販路費用、並行輸入、為替ヘッジ、地域ロックで手取りが変わる。
            </p>
          </article>

          <article className="tutorial-card">
            <div className="tutorial-card__top">
              <span className="tutorial-card__icon"><FactoryIcon /></span>
              <span>04</span>
            </div>
            <h3>作る数と在庫を決める</h3>
            <p>
              新作の初回プレスは数量指定が基本で、自動も選べる。その後の自動生産は需要に合わせ、数量指定すると毎月その数を生産して売れ残りは在庫になる。
              在庫は保管・値崩れコストがかかり、中古市場は発売からの年数で新作需要を置き換えていく。年末商戦（11月〜1月）はハードもソフトも大きく伸びる。
            </p>
          </article>
        </div>

        <div className="tutorial-notes">
          <div>
            <strong>ソフト開発ラインを増減できる</strong>
            <span>通常のソフト開発はラインごとに1本。得意ジャンルと熟練度が品質を左右し、最大8本まで増減できる。開発中はライン固定費が1.2倍になる。</span>
          </div>
          <div>
            <strong>ハードを作るにはハード開発ラインが必要</strong>
            <span>経営会議の「開発ラインを増減」でハード開発ラインを1本開設してから、ハードに参入する。開設20.0億円、維持費0.4億円/月（開発中は2倍）、最大1本。さらに時代に応じた研究開発費をまかなう資金が必要。</span>
          </div>
          <div>
            <strong>ハード開発ラインはハード開発中に閉鎖できない</strong>
            <span>ハードの開発が完了するまでラインを閉鎖できない。ハード参入の前に余裕をもって準備する。</span>
          </div>
          <div>
            <strong>ハード研究開発費は時代とともに急増する</strong>
            <span>8bit期は十数億円でも、3D期は数百億円。既存ハードメーカーは販売管理費とは別に毎月の研究開発費を負担し、新規参入には資金力が必要になる。</span>
          </div>
          <div>
            <strong>高性能ハードはソフトの価値も高める</strong>
            <span>グラフィック・音・ロード性能が高いハードほど、大作の品質とソフト需要が上がる。新作企画のハード選択で補正を確認できる。</span>
          </div>
          <div>
            <strong>価格と広告費は後から見直せる</strong>
            <span>発売後の自社ソフト・ハードは「価格を調整」「広告費を調整」で見直せる。COMの価格は発売時に需給とコストから決まり、その後は自動で変わらない。COMは追加広告を自動で判断する。</span>
          </div>
          <div>
            <strong>ハードは生産ラインで作る</strong>
            <span>月産1万台・3万台・10万台の生産ラインを複数開設し、機種を割り当てる。開設費・維持費は1986年基準で5.0 / 12.0 / 35.0億円、月0.1 / 0.25 / 0.7億円（休止中も発生）。3D期は設備・量産立ち上げ費が数倍に上がる。生産は固定で、売れ残りは在庫になる。</span>
          </div>
          <div>
            <strong>費用とロイヤルティは財務で見る</strong>
            <span>開発費は開発ラインの固定費として販管費に含まれる。開発中はソフト1.2倍、ハード2倍。生産ライン費用、販路費用、在庫、ロイヤルティ、ライン投資も損益計算書で確認できる。</span>
          </div>
          <div>
            <strong>1〜5キーで画面を切り替える</strong>
            <span>経営会議 / 開発・製品 / 海外・生産 / 財務・P/L / 市場・業界へ移動。入力欄やモーダル表示中は無効。</span>
          </div>
          <div>
            <strong>銀行から借入・返済する</strong>
            <span>経営会議の「銀行借入・返済」から来月の借入・返済を計画。企業価値が負の間は借入不可、返済は手元資金の範囲。月末に現金が0以下なら即倒産する。月利0.6%。</span>
          </div>
          <div>
            <strong>設定に戻っても続きから</strong>
            <span>進行はブラウザに自動保存される。ソロ経営は3スロットまで。</span>
          </div>
          <div>
            <strong>最後は企業価値で順位</strong>
            <span>{END_LABEL}まで生き残れば、順位と{SIMULATION_YEARS}年間の報告書が表示される。</span>
          </div>
          <div>
            <strong>1980年代は開発が短く、ハードの世代が上がると長くなる</strong>
            <span>1980年代はソフトもハードも開発期間が短い。ソフトの開発期間は80年代に短縮され、ハードは世代が上がるほど設計・検証に時間がかかる。</span>
          </div>
          <div>
            <strong>三大市場に10社規模の業界、新興8地域にも小規模ソフト会社</strong>
            <span>日本・北米・西欧州にはソフト会社10社ずつとハードメーカー、東欧州・中国・東アジア・インド・ロシア・中東・アフリカ・南米には小規模ソフト会社。開発当初は誰も海外展開しておらず、全社が本拠地中心で戦う。</span>
          </div>
          <div>
            <strong>弱小ソフト会社が毎月起業する</strong>
            <span>三大市場では毎月基本10%、新興地域は市場規模に応じて低い確率で起業する。業界全体が黒字なら起業が増え、赤字なら減る。成長してハードに挑む会社も出るが、資金と販売網は乏しい。</span>
          </div>
          <div>
            <strong>業界紙は市場ごとにしかない</strong>
            <span>業界紙は日本版・北米版・西欧州版・東欧州版・中国版・東アジア版・インド版・ロシア版・中東版・アフリカ版・南米版の11紙。紙面はいま見ている市場の企業と販売だけを扱い、世界全体の業界紙は存在しない。</span>
          </div>
          <div>
            <strong>新規IPは稀に大ヒットする</strong>
            <span>続編や旧作の強みに頼らない新規IPが、発売時にごく稀にブレイクする。大ヒット作は独自の販売ブーストと高いレビューで市場を変える。</span>
          </div>
          <div>
            <strong>ゲーム世帯は年々増え、1世帯2台まで</strong>
            <span>市場ごとにゲームをする世帯があり、毎年増える。1世帯が持てるゲーム機は2台まで。上限を超える購入は既存機の入替となり、実稼働台数は世帯数×2台を超えない。</span>
          </div>
          <div>
            <strong>看板シリーズはハードを動かす</strong>
            <span>人気シリーズの新作が発売されると、そのハードの販売が数か月から1年以上にわたって押し上げられる。シリーズを育て、どのハードで出すかが勢力図を変える。</span>
          </div>
          <div>
            <strong>人気IPは資金・ロイヤルティ・株式で囲い込む</strong>
            <span>ハードメーカーは看板IPの次回作を自社ハードに縛る契約を結べる。資金援助、ロイヤルティ優遇、資本提携のいずれかを提示する。COMハードも同じルールで人気IPを狙い、ソフト会社には提案が届く。</span>
          </div>
          <div>
            <strong>海外市場は自分たちで開拓する</strong>
            <span>貿易政策は最初は販売停止。必要なら海外市場ごとに直輸出・代理店・現地子会社などを選び、COMも時代が進むと海外に進出し始める。</span>
          </div>
          <div>
            <strong>既存タイトルは他機種へ移植できる</strong>
            <span>発売済みの自社オリジナルを別の販売中ハードへ。原作のジャンル・規模・価格・IPを引き継ぎ、移植版は別製品として発売される。</span>
          </div>
          <div>
            <strong>ハード開発にはハード開発ラインが必要</strong>
            <span>ハード開発ラインを1本開設してから本体を設計する。ハード開発中は固定費が2倍になる。</span>
          </div>
          <div>
            <strong>世界11市場の制覇を目指す</strong>
            <span>日本・北米・西欧州から始まり、隣接する市場へ順に販路を伸ばす。全11市場に進出し、企業価値で1位になれば世界制覇。倒産すれば、そこで終わり。</span>
          </div>
          <div>
            <strong>倒産しても終わりではない</strong>
            <span>別の会社、別のシード、あるいは観戦モードで同じ時代を眺められる。</span>
          </div>
        </div>

        <p className="tutorial-footnote">
          <StepIcon /> 迷ったら、経営会議の右側に出る「次の一手」と、各行動のプレビューを見る。
        </p>
      </div>
    </ModalShell>
  );
}
