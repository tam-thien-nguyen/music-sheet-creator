# Kiến trúc: từ link YouTube, mp3 hoặc video ra PDF sheet piano

Tài liệu này chốt thiết kế trước khi viết code. Ngày: 2026-12-29.

## App làm gì

1. Người dùng dán link YouTube, hoặc chọn file mp3 hay video.
2. App nghe bài và ghi lại giai điệu, hợp âm, nhịp, giọng.
3. Sheet hiện trên web. Người dùng nghe lại sheet cạnh bản thu gốc để biết sheet đúng đến đâu.
4. Người dùng chọn format, sửa nốt hoặc hợp âm nếu muốn.
5. Bấm **Tải PDF**. PDF in đúng format đang mở.

Hai format, đổi qua lại bất cứ lúc nào:

- **Format 1 (`lead`)**: khoá Sol, một dòng giai điệu, ký hiệu hợp âm ở trên.
- **Format 2 (`piano`)**: khoá Sol và khoá Fa. Tay phải là giai điệu. Tay trái có hai cách:
  - **Soạn từ hợp âm**, cho bài hát thường. Bản thu có ca sĩ, trống, guitar, nên không có tay trái piano nào để chép.
  - **Chép từ bản thu**, khi không có ai hát. App tự nhận ra, người dùng không phải chọn gì.

**App không lưu gì trên server.** Nhạc bị xoá ngay khi nghe xong. Sheet nằm trong trình duyệt của người dùng. App dành cho chủ app và bạn bè, vào bằng một mật khẩu chung.

**Không tốn thêm tiền và không cần Mac.** Web chạy trên Cloudflare, AI chạy trên Hugging Face, cả hai miễn phí. NAS chỉ lo link YouTube, và một máy tính ở nhà có thể làm thay nó.

## Các phần và nơi chạy

```
NAS hoặc máy ở nhà      trình duyệt                     Cloudflare            máy chạy AI
                                                                              1. Hugging Face
                                                                              2. máy tính ở nhà

yt-dlp <── link ─────── link YouTube
   │
   └────── tiếng ─────> file âm thanh hoặc video
                            │ tách tiếng
                            └── WAV ──────────────────> Worker ─────────────> Python + model
                                                                                   │
                        Score <── fromTranscription <── Worker <────────────── Transcription
                          ├── toAbc ──────> sheet trên màn hình, sửa được
                          ├── toPlayback ─> nghe lại, so với bản thu
                          └── makePdf ────> file PDF
```

Trình duyệt gọi NAS qua Worker và Cloudflare Tunnel, không gọi thẳng. Mọi chỗ dưới đây ghi NAS cho phần YouTube cũng đúng với máy tính ở nhà chạy cùng phần đó.

**Link YouTube chỉ là một cách để có file.** NAS trả tiếng về trình duyệt, rồi từ đó mọi nguồn đi chung một đường. Nhờ vậy chỉ có một cách tách tiếng và một cách gửi cho AI.

| Nơi | Việc | Khi nó tắt |
| --- | --- | --- |
| **Cloudflare** | trang web, mật khẩu, chuyển yêu cầu | cả app dừng |
| **Hugging Face** | chạy AI | dùng máy dự phòng ở nhà, nếu có |
| **NAS** | lấy tiếng từ YouTube, giữ đường hầm của phần YouTube | máy tính ở nhà làm thay, nếu nó đang chạy phần YouTube. Không có máy nào thì chỉ link YouTube dừng, gửi file vẫn chạy |

| Dữ liệu | Chủ | Sống bao lâu |
| --- | --- | --- |
| Âm thanh | trình duyệt | đến khi đóng trang. Máy chạy AI chỉ giữ nó trong RAM, đến khi nghe xong |
| Kết quả phân tích | máy chạy AI | 20 kết quả gần nhất, trong RAM. Điện thoại ngủ một lúc rồi hỏi lại vẫn lấy được |
| Đang làm đến đâu | trình duyệt | theo trang |
| `Score`: bản nhạc đang sửa | trình duyệt | theo trang, đến khi mở bài khác. Sau này nằm trong `localStorage` |
| Format đang xem | URL: `?format=lead` hoặc `piano` | theo trang |
| File PDF | người dùng | họ tự giữ |

Worker và NAS không giữ gì. Không có database, không có danh sách bài.

### Máy chạy AI: một chương trình, nhiều chỗ chạy

`services/transcriber` là một chương trình Python nhỏ có đúng một việc: nhận WAV, trả `Transcription`. Cùng một file chạy được ở:

| Nơi | Tiền | Khi nào dùng |
| --- | --- | --- |
| **Hugging Face ZeroGPU** | 0 đồng, 5 phút GPU mỗi ngày cho mỗi tài khoản | mặc định |
| **Máy tính bất kỳ ở nhà**: Mac, Windows hoặc Linux, RAM từ 8 GB | 0 đồng nếu có sẵn máy, không giới hạn lượt | khi Hugging Face hết lượt, hỏng hoặc đổi điều kiện |

Bây giờ mới có một máy, nên Worker chỉ biết một địa chỉ, `TRANSCRIBER_URL`. Khi thêm Hugging Face, nó thành một danh sách theo thứ tự ưu tiên: nơi đầu không nhận thì thử nơi kế tiếp. Máy ở nhà tự chạy `cloudflared` và có đường hầm riêng, không cần NAS.

Để đổi máy lúc nào cũng được, giữ một bản sao của model (khoảng 3 GB) trên NAS.

### Phần YouTube: NAS và máy tính ở nhà thay nhau

`services/youtube` chạy được trên cả NAS và máy tính ở nhà cùng lúc. Hai máy dùng chung một khoá Cloudflare Tunnel. Máy này tắt thì máy kia thay, không phải sửa gì ở Worker.

- **Khi cả hai cùng bật**, [Cloudflare tự chọn máy](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/), không chia đều và không cho mình chọn. Vì vậy hai máy phải chạy cùng một image và cùng cấu hình.
- **Một image cho cả chip Intel và chip Apple**, tức là `linux/amd64` cho NAS và `linux/arm64` cho Mac đời mới. Image dựng từ Alpine Linux, nơi Python và Node có sẵn bản cho cả hai. Không có ffmpeg, vì trình duyệt tự tách tiếng.
- **Đường hầm chỉ chuyển máy khi `cloudflared` mất kết nối.** NAS còn bật mà yt-dlp lỗi thì Cloudflare vẫn gửi yêu cầu tới NAS, và link nào cũng hỏng dù máy kia vẫn tốt. Vì vậy `cloudflared` phải dừng khi phần YouTube bị lỗi, và chạy lại khi phần đó hết lỗi.
- Phần YouTube tự bật và tắt `cloudflared`, trong `tunnel.py`. Cả hai nằm trong cùng một container, nên không cần quyền điều khiển Docker. `depends_on` của Docker Compose không đủ, vì nó chỉ kiểm tra lúc khởi động.
- **Một video lỗi không phải là máy lỗi.** Video riêng tư hay đã xoá chỉ trả mã lỗi `download`. Khi có một video lỗi, máy mới thử một video luôn có sẵn, chỉ lấy 10 kB đầu. Ba lần liền đều hỏng thì dừng `cloudflared`, rồi cứ 15 phút thử lại một lần.
- **Không kiểm tra khi chưa có lý do.** Bản thiết kế đầu ghi là kiểm tra đều đặn, nhưng YouTube chặn nhà nào hỏi quá nhiều. Bị chặn (`blocked`) thì đường hầm vẫn mở: máy kia dùng chung địa chỉ mạng nên cũng bị chặn, và trang cần báo đúng lý do.
- Cả hai máy cùng dừng thì Worker không gọi được đường hầm và trả `youtube-off`.

**Hai đường hầm, mỗi việc một đường.** Phần YouTube và máy AI dự phòng có khoá Cloudflare Tunnel riêng. Nếu đi chung, yt-dlp lỗi trên mọi máy thì đường hầm đóng, và máy AI vẫn tốt mà không gọi được. Đi riêng thì mỗi phần bật, tắt hoặc chuyển máy mà không ảnh hưởng phần kia. Một máy chạy cả hai phần thì chạy hai `cloudflared`.

### Hết 5 phút GPU thì sao

- 5 phút là thời gian GPU chạy, không phải độ dài bài nhạc.
- `transcriber` chỉ xin GPU cho lúc model chạy. Vẽ sheet và tạo PDF làm trong trình duyệt, không tốn GPU.
- Có máy dự phòng thì bài tự chuyển sang đó.
- Nhiều bạn bè cùng dùng thì thêm nút đăng nhập bằng Hugging Face, để mỗi người dùng 5 phút của chính mình. Bản đầu chưa có.
- **Không lập nhiều tài khoản cho một người để cộng lượt.** Đó là lách giới hạn, và Hugging Face có quyền khoá tài khoản bất cứ lúc nào. Mất tài khoản là mất luôn nơi chạy AI chính.

### Các cách đã bỏ

| Cách | Vì sao bỏ |
| --- | --- |
| Web cũng nằm trên NAS | NAS tắt là cả app dừng, kể cả khi chỉ gửi file |
| Bỏ hẳn NAS | mất link YouTube, vì YouTube hay chặn máy chủ trên mạng |
| AI chỉ trên Mac | Mac tắt hoặc hỏng là không tạo được bài mới |
| AI trên NAS | không đủ RAM và CPU: 4 GB và Celeron J3455, trong khi riêng SheetSage2 chiếm khoảng 2,8 GB |
| Thuê GPU (Modal) | phải có thẻ thanh toán, vượt mức miễn phí là mất tiền |
| Mua mini PC | tốn tiền. Có sẵn máy thì thêm vào danh sách được |
| Chỉ dùng một AI | Transkun chỉ hiểu tiếng piano và không cho nhịp, giọng, hợp âm. SheetSage2 không nghe được tay trái. App nhận cả bản thu chỉ có piano lẫn bài hát có ca sĩ, nên cần cả hai |
| Lấy thẳng file ABC của model làm bản nhạc | sửa hợp âm thì tay trái vẫn cũ, dời vạch nhịp là viết lại cả bài, và [lỗi #9](https://huggingface.co/m-a-p/SheetSage2/discussions/9) có thể làm hỏng cả file |

## Kiểu dữ liệu

### `Transcription`: những gì nghe được, tính bằng giây

Đây là dữ liệu duy nhất Python gửi ra. Nó không nhắc đến model cụ thể nào.

```ts
type Transcription = {
	engine: string // tên và phiên bản model
	duration: number
	beats: { time: number; position: number; meter: Meter }[] // position 1 là phách đầu ô nhịp
	keys: { time: number; key: Key }[]
	chords: { time: number; chord: string }[] // cú pháp Harte: "B:min/b3", "N" là không có hợp âm
	notes: { start: number; end: number; pitch: number; source: "vocal" | "instrumental" }[]
	piano?: { start: number; end: number; pitch: number; velocity: number }[] // mọi nốt của cả hai tay, chỉ có với piano độc tấu
}
```

### `Score`: những gì viết trên giấy, tính bằng nốt móc kép

```ts
type Score = {
	version: 1
	title: string
	composer: string
	tempo: number // số nốt đen mỗi phút
	length: number
	timing: { start: number; time: number }[] // mỗi phách rơi vào giây thứ mấy của bản thu
	meters: Change<Meter>[]
	keys: Change<Key>[]
	chords: Change<Chord | null>[] // null là không có hợp âm
	melody: Note[]
	accompaniment: Accompaniment // mọi thứ ngoài giai điệu
}

type Accompaniment =
	| { type: "arranged"; pattern: "broken" | "block" } // tay trái soạn từ hợp âm: rải nốt như ảnh 2, hoặc bấm cả hợp âm
	| { type: "recorded"; left: Note[]; right: Note[] } // chép từ bản piano độc tấu; right là nốt tay phải đánh kèm dưới giai điệu

type Change<T> = { start: number; value: T } // có hiệu lực đến lần đổi kế tiếp
type Note = { id: string; start: number; duration: number; pitch: number; grace?: Grace[]; roll?: number } // pitch theo MIDI
type Grace = { pitch: number; early: number } // nốt láy ngay trước, sớm hơn mấy giây
type Meter = { beats: number; unit: 2 | 4 | 8 | 16 }
type Key = { tonic: PitchName; mode: "major" | "minor" }
type Chord = { root: PitchName; quality: ChordQuality; bass?: PitchName }
type ChordQuality =
	| "maj" | "min" | "dim" | "aug" | "sus2" | "sus4" | "6" | "min6"
	| "7" | "maj7" | "min7" | "minmaj7" | "7sus4" | "dim7" | "hdim7"
type Format = "lead" | "piano"
```

Quy tắc:

- Hợp âm chỉ nằm ở `chords`. Tay trái kiểu `arranged`, dấu lặng, dấu nối, dấu thăng giáng và vạch nhịp đều được tính ra, nên không thể lệch nhau.
- `start` đếm từ phách đầu tiên của bài. Dời vạch nhịp chỉ đổi `meters`, không đụng nốt nào.
- `timing` giữ chỗ nhanh chậm của người đàn. Nó chỉ dùng để nghe lại, không hiện trên giấy. Sửa nốt hay dời vạch nhịp không làm nó đổi.
- Phần trước `meters[0].start` là ô nhịp lấy đà, như đầu ảnh 1.
- `melody` xếp theo thời gian và không chồng nhau. Nốt trong `accompaniment` thì chồng nhau được, vì một tay bấm nhiều nốt cùng lúc.
- Đổi hợp âm không làm đổi phần đệm kiểu `recorded`, vì đó là nốt đã chép.
- Nhỏ nhất là nốt móc kép, đúng bằng độ mịn của model. Chùm ba chỉ được ghi gần đúng.

### `Edit`: mọi cách sửa

```ts
type Edit =
	| { type: "addNote"; id: string; hand: "right" | "left"; start: number; duration: number; pitch: number }
	| { type: "changeNote"; id: string; start?: number; duration?: number; pitch?: number }
	| { type: "removeNote"; id: string }
	| { type: "setChord"; start: number; chord: Chord | null }
	| { type: "removeChord"; start: number }
	| { type: "startBar"; start: number } // chỗ này là đầu ô nhịp
	| { type: "setMeter"; start: number; meter: Meter } // từ ô chứa chỗ này đến lần đổi nhịp kế tiếp
	| { type: "transpose"; semitones: number } // đổi cả nốt, hợp âm và giọng
	| { type: "setPattern"; pattern: "broken" | "block" } // cách tay trái đánh hợp âm
```

- **Không làm được thì trả lại đúng object cũ.** Nhờ vậy web biết nút nào phải mờ đi, và không ghi bước thừa vào phần hoàn tác.
- **Các nốt trên cùng một đuôi nốt đổi độ dài và vị trí cùng nhau**, vì trên giấy chúng chỉ có một độ dài. Cao độ thì đổi từng nốt.
- **Nốt không đè lên nốt sau.** Kéo dài thì dừng ở nốt kế tiếp. Dời sớm hơn thì nốt trước ngắn lại.
- **`startBar` dời vạch nhịp gần nhất tới chỗ đã chọn**, và mọi vạch sau đó dời theo. Ô đứng trước dài ra hoặc ngắn lại, ví dụ thành 3/4. Ở ô đầu bài thì phần thừa thành ô lấy đà. Bản thiết kế đầu ghi là dời mọi vạch nhịp đi một số nốt móc kép, nhưng cách đó không sửa được bài chỉ lệch từ giữa trở đi. Bài thử piano độc tấu lệch đúng kiểu đó ở ba ô cuối, và một lần `startBar` là đúng.
- Dời vạch nhịp và đổi loại nhịp không đụng nốt nào.
- Thêm nốt vào tay trái chỉ có với kiểu `recorded`. Kiểu `arranged` thì sửa hợp âm hoặc đổi kiểu đệm.
- Hoàn tác là danh sách các `Score` cũ, vì `applyEdit` không sửa bản cũ.
- Sửa tên bài và tác giả làm cùng bước 5, vì tên bài thật đến từ YouTube hoặc tên file.

### Từ một bài nhạc đến sheet

Hai việc nối nhau trong trình duyệt, mỗi việc một hook:

```ts
// lib/recording.ts: lấy tiếng, từ link YouTube hoặc file
type Recording = { title: string; sound: Blob; url: string; length: number }
type SourceProblem = "link" | "download" | "youtube-off" | "no-audio" | "too-long"

// lib/listening.ts: AI nghe và viết
type Listening = { step: "busy"; since: number } | { step: "failed"; problem: ListeningProblem }
type ListeningProblem = "no-audio" | "no-beat" | "engine" | "no-transcriber"
```

- Bản gốc nghe được ngay khi có tiếng, không phải chờ AI. Sheet đến lúc bản gốc đang phát thì bản gốc vẫn phát tiếp.
- Không có phần trăm tiến độ. Model nghe theo đoạn 5 phút, nên đa số bài chỉ có một đoạn. Web hiện thời gian đã chạy.
- `link`: chữ người dùng dán không phải link của một video YouTube. Web tự biết, không hỏi server.
- `youtube-off`: không máy nào ở nhà lấy được tiếng YouTube. Web mời người dùng gửi file.
- `no-transcriber`: máy chạy AI đang tắt, đang bận, hoặc vừa khởi động lại và quên bài này. Web có nút thử lại.
- Server chỉ trả mã lỗi, web tự viết câu báo lỗi, giống karaoke.

## Ranh giới module

Một repo Yarn workspaces, giống karaoke:

```
apps/web/               Next.js static export: trang, tách tiếng, vẽ sheet, tạo PDF
apps/worker/            Cloudflare Worker: phục vụ web, mật khẩu, chuyển yêu cầu
packages/score/         hàm thuần, không biết đến mạng hay React
services/transcriber/   Python 3.10, chạy trên Hugging Face hoặc máy bất kỳ
services/youtube/       yt-dlp và cloudflared, chạy bằng Docker Compose trên NAS, máy tính ở nhà, hoặc cả hai
```

```ts
// packages/score
fromTranscription(t: Transcription, title: string): Score
applyEdit(score: Score, edit: Edit): Score // trả lại đúng object cũ khi không có gì đổi
findNote(score: Score, id: string): Note | undefined // với độ dài viết trên giấy
arrangeLeftHand(score: Score): Note[]
toAbc(score: Score, format: Format): Sheet
toPlayback(score: Score, format: Format): PlayedNote[]
parseChord(text: string): Chord | undefined // "Bm/D"
chordName(chord: Chord): string // ngược lại với parseChord

type Sheet = { abc: string; notesAt(char: number): string[] } // các nốt trên một đuôi nốt, thấp nhất trước
type PlayedNote = { start: number; end: number; pitch: number; hand: "right" | "left" } // giây của bản thu

// apps/web
extractAudio(sound: Blob): Promise<Blob> // WAV mono, 16 bit, 44,1 kHz
transcribe(wav: Blob, signal: AbortSignal): Promise<Transcription>
makePdf(score: Score, format: Format): Promise<Blob>
```

```
GET  /api/login             -> { isMember }
POST /api/login             <- { password }, -> cookie
GET  /api/youtube/:videoId  -> file tiếng, tên bài nằm trong header
POST /api/jobs              <- WAV, -> { id }
GET  /api/jobs/:id          -> 202 khi chưa xong, 200 kèm Transcription, 422 kèm mã lỗi
```

- Mọi đường dẫn khác cần cookie, không có thì nhận 401 `login`. `lib/membership.ts` nghe thấy 401 ở bất cứ lời gọi nào thì trang hiện lại ô mật khẩu. Ô đó đứng đúng chỗ của ô dán link. Bài mẫu không cần mật khẩu.
- `apps/worker/src/protocol.ts` giữ những gì web và Worker phải viết giống nhau: mã lỗi và tên header.
- `services/youtube` trả lời `GET /sound/:videoId` khi yêu cầu có đúng khoá. Trước khi mở cửa, nó tự kiểm tra các khoá quyền và mạng trong nhà, hỏng thì không chạy. Bình thường chỉ chương trình trong cùng container gọi được nó. `compose.local.yaml` mở thêm một cổng, chỉ cho chính máy đang chạy.
- Bản gốc phát bằng `HTMLAudioElement`, không giải nén cả bài vào bộ nhớ. Một bài 10 phút giải nén ra khoảng 220 MB.
- Web hỏi lại mỗi 2 giây. Một yêu cầu chờ vài phút sẽ đứt khi điện thoại khoá màn hình. Mất mạng 30 giây cũng không sao.
- `services/transcriber` có đúng hai đường dẫn đó, bỏ `/api`. Nó nghe từng bài một, vì một bài đã dùng hết RAM và CPU. Bài thứ năm gửi đến cùng lúc bị từ chối.
- Worker chỉ chuyển dữ liệu đi qua, không đọc hết vào bộ nhớ. Gói miễn phí cho 10 ms CPU mỗi yêu cầu, và thời gian chờ mạng không bị tính.
- **Gradio chỉ dành cho Hugging Face.** ZeroGPU chỉ nhận Gradio, nên Space sẽ cần thêm một file mỏng gọi cùng `engine.py`. Máy ở nhà không dùng nó: khi trình duyệt mất kết nối, Gradio bỏ luôn việc đang chạy, và kết quả chỉ lấy được một lần.
- Container AI ở nhà chạy code tải về cùng model, nên nó không có đường ra mạng, chỉ đọc được thư mục model, và không ghi được gì ngoài RAM. Mạng không có đường ra thì cũng không có đường vào, nên container thứ hai, `door`, đứng ở cả hai mạng và chỉ chuyển yêu cầu.
- **Hai chỗ làm AI nhanh gấp 2,5 lần mà kết quả không đổi một ký hiệu nào.** `RowLinear` trong `engine.py` thay một phép nhân mà PyTorch làm rất phí khi model viết từng ký hiệu một. Ba biến `MALLOC_*` trong `Dockerfile` giữ lại bộ nhớ thay vì trả rồi xin lại. Model phải chạy trong đúng luồng đã nạp nó, nếu không Transkun chậm đi một nửa.
- Cùng một bản thu thì container AI chỉ nghe một lần. Nó nhớ kết quả của 20 bài gần nhất trong RAM, không ghi ra đĩa, và quên hết khi tắt.
- Model không nằm trong image. `models.py` tải chúng một lần, đúng revision đã ghim, và kiểm mã SHA-256.
- `fromTranscription` lấy giọng hát làm giai điệu. Ô nhịp nào không có giọng hát thì lấy giai điệu của nhạc cụ, ví dụ đoạn dạo đầu.
- `fromTranscription` viết giọng hát trầm lên một hoặc nhiều quãng tám, khi nốt ở giữa thấp hơn nốt Đô giữa đàn. Nếu không, giọng nam nằm quá thấp dưới khoá Sol. Nhạc cụ giữ nguyên quãng tám.
- `fromTranscription` cũng dọn hai lỗi đã gặp ở bài thật đầu tiên:
  - Ô nhịp lẻ nửa phách đứng một mình giữa bài 4/4 được bỏ nửa phách thừa: 9/8 thành 4/4, 5/8 thành 2/4. Đó là chỗ người đàn chậm lại. Ô 2/4 thì giữ, vì nhạc pop có dùng.
  - Tên hợp âm viết theo giọng của bài: giọng Bb thì ghi `Bb`, `Eb`, không ghi `A#`, `D#`.
- Khi bản thu chỉ có piano, `services/transcriber` chạy hai model trên cùng một file, và `fromTranscription` ghép lại:
  - **Transkun** cho mọi nốt của cả hai tay. Giai điệu là nốt cao nhất của tay phải. Nốt của SheetSage2 chỉ dùng để nhận ra đâu là giai điệu, vì nó nghe sai quãng tám ở đoạn rất cao.
  - **SheetSage2** cho vạch nhịp, giọng và hợp âm.
  - Nhịp đi theo từng nốt người đàn đánh, không dùng một tempo cố định, vì người đàn thật chậm lại ở cuối câu.
  - Chia tay theo khoảng trống lớn nhất giữa các nốt, và ranh giới đó chỉ đổi từ từ.
  - Nốt láy và cú vuốt rất nhanh vào nốt chính thành `grace`, không thành hợp âm. `early` là số giây nó đến trước nốt chính, để khi nghe lại cú vuốt nhanh như bản thu.
  - Hợp âm rải nhanh từ dưới lên có thêm `roll`, và `toAbc` vẽ đường lượn sóng trước nó.
- **Không có ai hát thì app luôn chép cả hai tay**, vì app này làm cho người chơi piano. Trước đó app còn so hai AI với nhau để đoán có phải piano không. Bỏ phép đoán đó, vì một bản piano thật chỉ khớp 49% và bị coi là bài hát.
- **Khi có hai tay, `followPlayer` dời từng phách tới chỗ phím được bấm**, tối đa 1,2 nốt móc kép. Model nghe đúng nhịp nhưng lệch tới một phần năm phách khi người đàn co giãn, và lúc đó nốt bị viết sai chỗ. Chỗ người đàn cố ý nghỉ vẫn còn nguyên, vì `timing` giữ giây thật của từng phách.
- **Chia hai tay theo tầm tay**: không tay nào với quá 14 nửa cung, hai tay cách nhau ra, và nốt trầm thuộc về tay trái.
- Ô nhịp im lặng trước nốt đầu tiên bị bỏ.
- **Dấu thăng giáng viết sao cho dễ đọc**: nốt nối từ trước thì không ghi lại dấu, và một hợp âm không bao giờ có hai nốt trên cùng một dòng kẻ, vừa giáng vừa bình.
- `toAbc` viết đoạn quá cao thấp xuống một quãng tám, kèm chữ `8va` và `loco`. abcjs không có ký hiệu này nên phải ghi bằng chữ. `Score` vẫn giữ cao độ thật, nên nghe lại và đổi giọng không bị sai.
- `toPlayback` đi theo `timing`, nên sheet và bản thu chạy cùng lúc. Người dùng đổi qua lại giữa hai bên ngay tại chỗ đang nghe. Ở format 1 nó đánh thêm hợp âm, để nghe được hợp âm sai.
- `toAbc` tách nốt dài ở vạch nhịp và ở đầu phách rồi nối lại, để dễ đọc như ảnh 1.
- `makePdf` tự vẽ lại sheet, mỗi dòng một SVG, để ngắt trang giữa các dòng. Sheet trên màn hình phải vẽ cả bài trong một SVG, vì cách kia làm hỏng việc kéo nốt nếu sau này cần. Bản này sửa bằng nút và phím, chưa kéo được.
- `toAbc` viết bè phụ của tay phải thành bè thứ hai trên cùng khuông, khi nó không cùng nhịp với giai điệu.
- Nghe lại phải dùng `toPlayback`, không dùng phần phát nhạc có sẵn của abcjs. Khi một nốt có dấu thăng giáng được nối qua vạch nhịp, abcjs quên dấu đó ở các nốt sau và đánh sai.
- Web và `makePdf` tự viết tên bài và tác giả, không để abcjs viết. abcjs vẽ tên dài tràn ra ngoài trang, và đổi `%` thành ký tự rộng `％`. Tên có ký tự mà font không có, như tiếng Nhật hay emoji, vào PDF dưới dạng hình.
- `makePdf` nạp font của PDF vào trang trước khi vẽ. abcjs đo chữ bằng font đang có, nên thiếu font thì chữ lệch chỗ. Đó là lý do tên bài ở bản thử lệch sang phải.
- `lib/drawing.ts` tự chọn chỗ xuống dòng, khoảng bốn ô một dòng. Chỉ cần một ô dày nốt là abcjs chia dòng lung tung. Phần này đọc `tune.explanation`, thứ abcjs không ghi trong tài liệu, nên phải kiểm lại khi nâng phiên bản.
- `makePdf` ghi dấu giáng và thăng của hợp âm bằng `b` và `#`. abcjs đổi chúng sang ♭ và ♯, font trong PDF không có hai ký hiệu đó, và `Bb` in ra thành `B`. Phải có test cho lỗi này, vì sheet vẫn trông bình thường.
- File được tách tiếng trong trình duyệt, vì Cloudflare gói miễn phí chỉ cho mỗi lần gửi 100 MB. WAV khoảng 5,3 MB mỗi phút, nên mỗi bài dài tối đa 15 phút. 44,1 kHz là tốc độ Transkun cần.

## Công nghệ

| Việc | Chọn | Giấy phép |
| --- | --- | --- |
| Web và API | Next.js static export, Cloudflare Worker, TypeScript, Tailwind, Vitest, như karaoke | MIT |
| Nghe nhạc | [SheetSage2](https://huggingface.co/m-a-p/SheetSage2) | **CC BY-NC 4.0, cấm dùng thương mại** |
| Nghe cả hai tay piano | [Transkun](https://github.com/Yujia-Yan/Transkun) 2.0.1, khoảng 51 MB kèm sẵn model | MIT |
| Chạy AI | [Hugging Face ZeroGPU](https://huggingface.co/docs/hub/spaces-zerogpu), Gradio | dịch vụ miễn phí; Gradio theo Apache-2.0 |
| Vẽ khuông nhạc, phát thử | [abcjs](https://docs.abcjs.net) 6.7 | MIT |
| Tiếng piano khi nghe lại | [Salamander Grand Piano](https://archive.org/details/SalamanderGrandPianoV3) của Alexander Holm, 30 file mp3 qua gói `@audio-samples/piano-mp3-velocity8` | CC BY 3.0, phải ghi tên tác giả trên trang |
| Tạo PDF | [jsPDF](https://github.com/parallax/jsPDF) và [svg2pdf.js](https://github.com/yWorks/svg2pdf.js), font Noto Serif | MIT, font theo OFL |
| Tách tiếng khỏi file | [Mediabunny](https://mediabunny.dev) | MPL-2.0 |
| Tải YouTube | [yt-dlp](https://github.com/yt-dlp/yt-dlp) kèm `yt-dlp-ejs`, chạy với Node | Unlicense; Node theo MIT |
| Đưa bản mới lên | Cloudflare tự build từ GitHub, như karaoke. Không cần Mac | gói miễn phí |
| Đường vào nhà | hai Cloudflare Tunnel, mỗi cái một tên miền con mới | Apache-2.0 |

Vì sao SheetSage2: một model cho cả giai điệu, hợp âm, nhịp và giọng. Theo số liệu của chính tác giả, F1 giai điệu giọng hát trên RWC-Pop là 82,5%, còn bản SheetSage đầu là 62,7%. Hợp âm trưởng/thứ đúng 64–90% tuỳ bộ dữ liệu.

**Phương án dự phòng**, nếu SheetSage2 không đủ tốt hoặc app cần dùng thương mại: [Demucs](https://github.com/adefossez/demucs) tách giọng, [GAME](https://github.com/openvpi/GAME) ghi nốt, [Beat This!](https://github.com/CPJKU/beat_this) tìm nhịp, [BTC](https://github.com/jayg996/BTC-ISMIR19) tìm hợp âm. Mã nguồn của cả bốn đều là MIT, nhưng phải ghép bốn phần, tự tìm giọng của bài và kiểm tra giấy phép của từng file model. `Transcription` giữ nguyên.

## Giao diện

Theo ảnh trang Mintlify mà người dùng gửi ngày 29/12, bản lưu ở `prototype/samples/web-style.png`. Chỉ lấy phong cách. Không chép logo, hình vẽ hay chữ của họ.

- **Nền trắng, nhiều khoảng trống.** Cột giữa có hai đường kẻ dọc mảnh, các phần ngăn nhau bằng đường kẻ ngang mảnh. Không dùng bóng đậm.
- **Màu**: chữ và nút chính `#08090a`, chữ phụ `#66716d`, đậm hơn ảnh mẫu một chút để chữ nhỏ dễ đọc, nền thẻ `#faf8f5`, nền xanh nhạt `#ebf5f1`. Xanh lá chỉ dành cho mục đang chọn và nốt đang phát.
- **Chữ**: tên trang và tên bài dùng Noto Serif, cùng font với PDF. Còn lại dùng Inter. Cả hai có đủ dấu tiếng Việt và tiếng Đức.
- **Tiêu đề hai câu**: câu đầu đen, câu sau xám, có một vạch xanh ngắn ở lề trái.
- **Nút**: góc bo nhỏ. Nút chính nền đen chữ trắng có dấu `›`, nút phụ nền trắng viền mảnh.
- **Thẻ**: bo góc vừa, viền mảnh, nền `#faf8f5`. Tờ sheet nằm trên thẻ trắng.
- **Hình trang trí**: các đường cong song song màu xanh trong ảnh rất giống khuông nhạc. App dùng năm đường.

### Sửa sheet

Nút "Sửa" bật chế độ sửa. Lúc đó bấm vào nốt là chọn nốt và nghe riêng nốt đó, còn bình thường thì bài phát từ nốt được bấm.

- **Đang chọn một nốt hoặc dấu lặng**: đổi cao độ, độ dài, vị trí, hợp âm và nhịp, xoá hoặc thêm nốt. Nút "Đầu ô nhịp" dùng khi vạch nhịp nằm sai chỗ.
- **Chưa chọn gì**: đổi giọng cả bài và cách đánh tay trái.
- **Ô hợp âm chỉ hiện hợp âm viết đúng tại chỗ đang chọn.** Chữ mờ trong ô là hợp âm đang có hiệu lực. Xoá trống thì hợp âm đứng trước kéo dài tiếp. Hai tay chép từ bản thu không có ô này, vì sheet đó không ghi hợp âm.
- **Bấm "Nghe sheet" thì phát từ nốt đang chọn**, để sửa xong nghe lại ngay.
- **Phím tắt**: mũi tên lên xuống đổi nửa cung, thêm Shift là một quãng tám, trái phải sang nốt bên cạnh, Delete xoá, Ctrl+Z hoặc ⌘Z hoàn tác, Esc bỏ chọn.
- Nốt đang chọn có quầng sáng, để phân biệt với nốt đang phát.
- Các việc làm được tại một chỗ nằm trong `lib/corrections.ts`. Nút và phím tắt đều lấy từ đó.
- Phần đã sửa mất khi tải lại trang. Bước 5 phải quyết định có giữ lại trên máy của người dùng không, vì lúc đó là bài thật.

### Bài mẫu tách khỏi nhạc của người dùng

Dưới ô dán link chỉ có một phần: nhạc của người dùng, hoặc bài mẫu, không bao giờ cả hai. Lúc mới vào thì chưa có gì. "Xem bài mẫu" mở phần bài mẫu, và khi đã có nhạc thì phần đó có link quay về. Trước đó hai bài mẫu là hai tab đứng cạnh tab của bài đó, dù chúng không liên quan gì tới nhau.

### Ba ngôn ngữ: Việt, Anh, Đức

Làm giống `karaoke`. Mọi chữ người dùng thấy đều nằm trong `lib/messages/`, mỗi ngôn ngữ một file. Tiếng Việt viết trước, và bản Anh, bản Đức thiếu câu nào thì `yarn typecheck` báo lỗi. Tiếng Đức xưng hô bằng "du".

- **Chọn ngôn ngữ**: theo trình duyệt, không có trong ba thứ tiếng thì dùng tiếng Anh. Ô chọn ở góc trên bên phải, và lựa chọn chỉ lưu trên máy của người xem.
- **Trang chỉ hiện ra khi đã biết ngôn ngữ**, để không ai thấy chữ đổi trước mắt. File HTML dựng sẵn vì vậy chưa có nội dung, chỉ có tên trang và một câu mô tả tiếng Anh.
- **Đổi ngôn ngữ không đụng tới bản nhạc.** Tên hai bài mẫu nằm trong `lib/messages/`, không nằm trong `Score` của chúng. Nhờ vậy đổi giữa lúc đang nghe thì tiếng không ngắt và sheet không phải vẽ lại. Tên bài thật do người dùng đưa vào thì không dịch.
- **Chữ trên nút phải ngắn.** Trên điện thoại hai nút của thanh phát đứng cạnh nhau, chữ dài làm chúng nhảy thành hai hàng.

## Bảo mật và chi phí

- Từ ngoài chỉ vào được đúng một container trên NAS, và container đó không vào được chỗ nào khác. Các lớp chặn nằm ở mục dưới.
- Không mở cổng nào của router. Cả hai đường hầm chỉ nhận yêu cầu có khoá của Worker. Không đưa trang quản lý DSM ra internet.
- Mọi API đều cần đăng nhập. Mật khẩu chung đổi lấy một cookie `HttpOnly` dùng được một năm, ký bằng khoá sinh từ chính mật khẩu, nên đổi mật khẩu là mọi người phải vào lại. Mỗi IP được thử 10 lần mỗi phút, và mật khẩu ngắn hơn 12 ký tự thì không ai vào được.
- Mật khẩu của app, token Hugging Face và khoá của NAS nằm trong secrets của Cloudflare, không vào git và không xuống trình duyệt.
- NAS chỉ nhận mã video 11 ký tự và tự dựng lại link, không chuyển nguyên chữ người dùng gõ cho yt-dlp.
- Không có chỗ nào tự tính tiền. Tài khoản Hugging Face miễn phí hết lượt thì bị từ chối, không bị trừ tiền. Không nhập thẻ.
- Âm thanh đi qua máy của Hugging Face khi phân tích. `transcriber` xoá file ngay khi nghe xong.
- Máy dự phòng ở nhà chỉ nhận yêu cầu có đúng khoá, và chỉ qua đường hầm riêng của nó.

### Trên NAS chỉ có một container, và nó không đi đâu khác được

Yêu cầu của người dùng, không đổi nếu họ chưa đồng ý. Mọi lớp dưới đây đều bắt buộc:

| Lớp | Cách làm | Chặn được gì |
| --- | --- | --- |
| Đích của đường hầm | file cấu hình nằm sẵn trong image, chỉ có một đích là chương trình YouTube trong chính container đó. Yêu cầu khác nhận 404 | vào DSM, thư mục chung hay máy khác qua đường hầm |
| Cấu hình đường hầm nằm ở nhà | dùng [đường hầm quản lý bằng file](https://developers.cloudflare.com/tunnel/advanced/local-management/configuration-file/), tạo bằng `yarn tunnels` | bấm nhầm một ô trên trang Cloudflare. **Không** chặn được người đã lấy tài khoản: `cloudflared` nhận cấu hình mới từ Cloudflare và không có tuỳ chọn từ chối. Người đó bị chặn ở dòng `gate` |
| Chỉ một container nhận yêu cầu | `cloudflared` và phần YouTube nằm chung một container. Container thứ hai, `gate`, dùng cùng image, chỉ dựng luật chặn ở dòng dưới và không nhận gì từ đâu. Không gắn `docker.sock` | điều khiển các container khác, tức là điều khiển cả NAS |
| Không thấy file của NAS | không gắn thư mục nào. Ổ đĩa của container chỉ đọc, file tạm nằm trong RAM | đọc, sửa hay xoá dữ liệu trên NAS |
| Quyền thấp nhất | không phải root, `cap_drop: ALL`, `no-new-privileges`, không `privileged`, không `network_mode: host`, có giới hạn RAM và CPU | leo quyền, làm NAS đứng máy |
| Không gọi được mạng trong nhà | `gate` giữ mạng của container và chặn trong đó mọi địa chỉ riêng, gồm cả NAS. Phần YouTube dùng chung mạng này, chỉ chạy sau khi đã chặn xong, và không có quyền gỡ luật. `gate` hỏng thì phần YouTube không chạy | dùng container làm bàn đạp sang DSM, router hay máy khác, kể cả khi đường hầm bị trỏ sang chỗ khác từ xa. Mặc định Docker **không** chặn điều này |
| Chỉ nhận mã video | 11 ký tự, chương trình tự dựng link YouTube | bắt container mở một địa chỉ khác |

Khoá của đường hầm chỉ mở được đường hầm đó. Bản sao model trên NAS nằm ngoài container, và container không thấy nó.

Đường hầm của máy AI cũng có đủ các lớp này, với một `gate` riêng trong `services/transcriber/compose.yaml`. `gate` đó để hở đúng một chỗ trong nhà, là cổng 8789 của container AI. Container AI thì vẫn không có đường ra mạng.

**Phải thử, không chỉ tin cấu hình.** Từ trong container, gọi cổng 5000 và 5001 của NAS, trang của router và một máy khác trong nhà: tất cả phải hỏng. Gọi YouTube thì phải được. Thử lại sau mỗi lần cập nhật DSM hay Container Manager. Chưa qua phép thử này thì chưa mở đường hầm.

**Phần còn lại không chặn hết được:** container dùng chung nhân Linux với NAS. Một lỗ hổng của nhân có thể cho nó thoát ra. Cách giảm: cập nhật DSM, và quyền thấp nhất như trên. Container vẫn ra được internet, nên ai chiếm được nó thì dùng được đường mạng của nhà.

## Đã kiểm chứng

Bằng trang thử, đã xoá:

- Một bản nhạc vẽ ra được cả hai format, có hợp âm `Bm/D` và tiêu đề tiếng Việt.
- Click một nốt tìm ra đúng nốt trong dữ liệu. Sửa ở format 1 thì format 2 đổi theo.
- Kéo nốt đúng số bậc khi vẽ một SVG, sai khi vẽ mỗi dòng một SVG. Kéo lên cho số âm, ngược với tài liệu của abcjs.
- PDF 40 ô nhịp cho cả hai format tạo xong trong chưa tới 0,2 giây trên Chrome của Mac. Đủ dấu tiếng Việt, tự sang trang giữa hai dòng. File nặng 0,8 và 1,6 MB khi chưa nén.

Với một bài thật, 90 giây, do SheetSage2 nghe qua bản demo công khai:

- Kết quả dựng được thành PDF của cả hai format: 30 ô nhịp, 135 nốt, 32 hợp âm.
- Hợp âm hợp với giọng Bb, và 27 trên 30 ô đúng nhịp 4/4. Đây mới là xem có hợp lý không, chưa so với sheet gốc.
- Dòng giọng hát trống, vì bài này là piano độc tấu.

Với chính bài đó, chạy Transkun trên Mac, chỉ dùng CPU:

- Bài thử có sẵn đáp án, do Mac đàn: đúng 63/63 nốt tay phải và 120/120 nốt tay trái, thừa 13 nốt. Đoạn 52 giây mất khoảng 20 giây.
- Bài thật dài 100 giây: 348 nốt. Khoảng 99% rơi đúng vào lưới nốt móc đơn hoặc móc kép. Dựng được PDF hai tay, 33 ô nhịp, ô nào cũng đủ phách.
- Tay trái cho thấy ba ô nhịp lạ của SheetSage2 là chỗ người đàn chậm lại hoặc ngân lâu.

Với chính bài đó, chạy `packages/score`, không chỉnh tay chỗ nào:

- Cả 345 nốt Transkun nghe được, sau khi bỏ các nốt chỉ chạm nhẹ, đều có trên sheet. Khi phát lại, một nửa số nốt lệch dưới 8 ms, 95% lệch dưới 38 ms. Mốc giây của phách được dựng lại từ các file thử cũ, chưa phải lấy thẳng từ SheetSage2.
- Hai trong ba ô nhịp lạ và ranh giới các đoạn `8va` ra đúng như bản chỉnh tay.

Với một bài piano thật dài 265 giây, chạy cả đường đi trên máy:

- AI nghe bài này trong 160 giây trên Mac M1 Pro, Docker được 5 nhân: SheetSage2 90 giây, Transkun 70 giây. SheetSage2 luôn nghe cả một khung 300 giây, nên bài ngắn cũng mất hơn một phút.
- Cả 2027 nốt Transkun nghe được đều có trên sheet. Khi phát lại, một nửa số nốt lệch dưới 3 ms, 95% lệch dưới 19 ms.
- Đo lại từng nốt trong chính bản thu: 1973 nốt có thật, 54 nốt chưa chắc. Các nốt trong một hợp âm của tay phải cách nhau 6 ms ở giữa, nên đó là hợp âm, không phải nốt đánh nối nhau.
- Ô nhịp lạ thứ ba thì chưa. SheetSage2 đặt vạch nhịp muộn một phách từ đó, nên ba ô cuối lệch một phách. Nốt vẫn đúng, và nút "Đầu ô nhịp" sửa được bằng một lần bấm.

Trang web ở bước 4, chạy bản đã build trong Chrome trên Mac, ở ba cỡ màn hình:

- Nốt xanh trên sheet đúng là nốt đang phát, ở mọi chỗ đã so với `toPlayback`, cả với bài đã thử.
- Tiếng đàn không bị vỡ và không bị ngắt, kể cả khi tab nằm ở nền.
- Tạo PDF mất dưới 0,3 giây, file nặng 0,15 đến 0,3 MB. Không dòng nhạc nào bị cắt giữa hai trang.

Bằng cách đọc nguồn gốc:

- SheetSage2 không nghe được tay trái. Nó chỉ có tám loại kết quả: mốc thời gian, nhịp, cấu trúc bài, giọng, hai kiểu hợp âm và hai kiểu giai điệu. Không có tuỳ chọn nào thêm được.
- Transkun dùng PyTorch như SheetSage2, và đang chạy trên ZeroGPU trong [một demo công khai](https://huggingface.co/spaces/allensu123/transkun-online).
- SheetSage2 cần Python 3.10 hoặc 3.11, và nhận thẳng mảng âm thanh.
- Synology liệt kê DS918+ trong các máy dùng được Container Manager.
- yt-dlp cần một JavaScript runtime cho YouTube. Node từ 22 trở lên dùng được với `--js-runtimes node`.
- Container của phần YouTube chạy được trên Mac với mọi khoá quyền ở mục Bảo mật, và lấy tiếng một video 10 phút rưỡi trong 6 giây. 128 MB bộ nhớ là đủ.
- Trên NAS (nhân Linux 4.4.302, chip Intel), Container Manager dựng được image từ Dockerfile, và cả năm phép thử đều đạt ngày 29/12/2026: đủ các khoá quyền, không gọi được NAS, router hay Mac, Node 24 chạy được, và yt-dlp lấy tiếng video đó trong 11 giây. Trước đó yt-dlp cũng lấy được trong cả bảy lần, từ 5 đến 13 giây.
- Phải chọn tiếng tối đa hai kênh. Nếu không, yt-dlp lấy bản tiếng vòm: nặng gấp ba, và có khi là AC-3 mà trình duyệt không đọc được.
- Docker trên Mac trả lời thay cho cả địa chỉ không có máy nào. Vì vậy khi chưa có luật chặn, phép thử mạng trong nhà trên Mac luôn hỏng.
- `gate` trong `services/youtube` chặn được container vào mạng trong nhà mà vẫn để nó ra internet. Đã thử trên Mac: có luật thì qua phép thử, gỡ luật thì hỏng, phần YouTube không tự gỡ được, và khởi động lại thì luật tự trở lại. Docker trên Mac không cần chỉnh gì thêm.
- Từ container đường hầm của máy AI trên Mac: gọi được đúng cổng 8789 của AI và internet, không gọi được cổng khác của AI, Mac, router. Cũng những địa chỉ đó, một container không có `gate` thì gọi được. Luật chặn không tự gỡ được, vì container không có quyền nào.
- Cả đường đi qua Cloudflare chạy được ngày 30/12/2026, từ tên miền thật tới Mac: đăng nhập, gửi một file dài 4 phút 25 giây, ra sheet, và lấy tiếng một video YouTube 10 phút rưỡi trong 16 giây. Gọi thẳng vào đường hầm mà không có khoá thì nhận 401, đường dẫn khác thì 404. Bài đó AI đã nghe trước, nên chưa đo thời gian chờ của bài mới.
- `cloudflared` nhận cấu hình gửi từ Cloudflare cả khi chạy bằng file, theo [mã nguồn](https://github.com/cloudflare/cloudflared/blob/master/orchestration/orchestrator.go) đọc ngày 30/12/2026. Chưa thử đổi thật từ xa.
- Không đặt luật chặn trong tường lửa của NAS được. DSM đưa luật viết vào `INPUT` sang một danh sách riêng, `DOCKER-USER` không có tác dụng, và nhân Linux của NAS này không có bảng `raw`. [Một báo cáo](https://github.com/telnetdoogie-labs/synology-docker/issues/134) đo được rằng DSM dựng lại tường lửa khoảng 6 giây sau mỗi lần container khởi động hay dừng.
- ZeroGPU cho tài khoản miễn phí tạo 2 Space, nếu đã xác nhận email và tài khoản trên 30 ngày. Mỗi ngày có 5 phút GPU. Hỗ trợ đúng PyTorch 2.8.0 và Python 3.10.13 mà model dùng được.
- Gradio có API hai bước: gửi yêu cầu để lấy mã, rồi dùng mã đó lấy kết quả. Nó giữ các kết quả gần nhất trong bộ nhớ.
- Score Studio cho người dùng đăng nhập bằng Hugging Face để dùng lượt của chính họ, nên cách đó làm được.
- Đã có người chạy SheetSage2 trên ZeroGPU: [Score Studio API](https://huggingface.co/spaces/Reubencf/Score-Studio-API), đang hoạt động ngày 29/12.
- PyTorch 2.8.0 có bản cài sẵn cho Mac chip Apple, Windows và Linux. Script của model tự chạy bằng CPU khi máy không có GPU NVIDIA.

## Chưa kiểm chứng

- **SheetSage2 nghe đúng đến đâu.** Mới có một bài và chưa so với bản gốc. Chưa thử bài nào chắc chắn có giọng hát tiếng Việt.
- **Chép hai tay với nhiều kiểu bài.** Mới có hai bài. Trên bài thứ hai (4 phút 25 giây, có co giãn nhịp) cả 2030 nốt đều có trên sheet, một nửa lệch dưới 3 ms, 95% dưới 33 ms, và không tay nào phải với quá tầm. Chưa có liên ba, và khi nghe sheet mọi nốt mạnh như nhau.
- **Cách nhận ra nốt láy.** Các ngưỡng dựa trên ba nốt láy của một người đàn.
- **5 phút GPU mỗi ngày được mấy bài.** Với SheetSage2, bản demo ở trên xin tối đa khoảng 2 phút cho bài 4 phút, tức là ít nhất 2 bài mỗi ngày. Số đó gồm cả lúc vẽ PDF và tạo tiếng piano mà app không cần. Với Transkun, một demo khác ghi 10–15 giây cho bài 5 phút.
- Worker gửi WAV tới một Space để riêng tư bằng token, và Space tự thức dậy sau khi ngủ.
- `transcriber` chạy được trên máy ở nhà, và tốc độ khi máy không có GPU NVIDIA, gồm cả Mac.
- **`services/youtube` trên hai máy cùng lúc**: chuyển máy khi một máy tắt. Việc dừng `cloudflared` khi yt-dlp lỗi mới có test, chưa gặp lỗi thật.
- Hai container của phần YouTube tự chạy lại đúng thứ tự sau khi NAS khởi động lại.
- Tách tiếng, nghe sheet và tải PDF trên iPhone, và trên Safari hay Firefox nói chung. Nút gạt im lặng của iPhone có thể làm mất tiếng.

## Rủi ro

- **Kết quả là bản nháp.** Model giả định cả bài có một tempo chính và không dành cho nhạc cổ điển. Vì vậy sheet hiện ra để xem và sửa trước khi tải PDF.
- **Model đổi làm app hỏng.** [Lỗi #11](https://huggingface.co/m-a-p/SheetSage2/discussions/11) đang mở từ 22/12: model gốc cập nhật và SheetSage2 không tải được. Cách tránh: ghim đúng revision của cả hai model và giữ một bản sao trên NAS. Ghim revision cũng cần cho an toàn, vì `trust_remote_code` chạy code tải về.
- **Hugging Face đổi điều kiện miễn phí.** Họ đã làm vậy với loại Space dùng CPU: giờ phải trả tiền mới tạo được. Khi đó chuyển sang máy ở nhà bằng cách sửa `TRANSCRIBER_URL`.
- **YouTube.** Điều khoản của YouTube không cho tải video khi chưa được phép. Chỉ dùng với video của bạn hoặc video được phép tải. YouTube tạm chặn cả nhà khi bị hỏi quá nhiều lần, đã gặp ngày 30/12/2026 sau một buổi thử. Trang báo riêng lỗi này (`blocked`), và trình duyệt giữ tiếng của một link trong một ngày để không phải hỏi lại. YouTube cũng hay đổi, nên phải cập nhật yt-dlp khi tải bị lỗi. Khi đó người dùng vẫn gửi file được.
- **Giấy phép của SheetSage2** cho phép dùng phi thương mại. Không thu tiền và không đặt quảng cáo.
- **DSM 7.3 là bản cuối cho DS918+.** NAS không giữ dữ liệu gì của app, nên chuyển phần YouTube sang máy khác, hoặc chạy thêm một máy, chỉ là chép `compose.yaml` và `.env`.

## Không làm trong bản đầu

- Danh sách bài, đăng nhập bằng Hugging Face, chia sẻ sheet bằng link.
- Lời bài hát, chùm ba, giai điệu nhiều bè.
- Sửa từng nốt của tay trái soạn từ hợp âm. Nó đổi theo hợp âm và kiểu đệm.
- Chép tay trái khi bài có nhiều nhạc cụ hoặc có ca sĩ.
- Xuất MusicXML hoặc MIDI.

## Các bước

1. ~~Nghe thử bằng demo có sẵn~~: đã xong với một bài piano độc tấu.
2. **Thử hai đường nối dễ hỏng nhất**: NAS lấy tiếng một link YouTube từ một container đã khoá như mục Bảo mật và đã qua phép thử ở đó, và Worker gửi WAV tới một Space rồi nhận kết quả. Nửa Hugging Face chờ đến khoảng 29/1/2027, khi tài khoản đủ 30 ngày. *Nửa NAS đã xong: `services/youtube` là bộ thử, chạy lại sau mỗi lần cập nhật DSM hay Container Manager.*
3. ~~`packages/score` với test~~: đã xong. Dữ liệu trong test là đoạn nhạc tự tạo hoặc nhạc đã hết bản quyền, vì repo có thể public. Bài đã thử chỉ dùng để xem trên máy.
4. ~~Web với dữ liệu mẫu~~: đã xong, với hai bài đã hết bản quyền trong `lib/sample.ts`. Nút đổi sang bản thu gốc cần file nhạc, nên nối vào ở bước 5.
5. **Nối thật**, từng phần:
   - ~~Link YouTube và file nhạc trên máy của mình~~: đã xong. Web lấy tiếng qua Worker và `services/youtube`, rồi phát bản gốc.
   - ~~Đưa lên mạng~~: đã xong ngày 30/12/2026, theo [ONLINE.md](ONLINE.md). Cả hai phần ở nhà đang chạy trên Mac. Còn đưa phần YouTube sang NAS.
   - ~~Nối AI trên máy của mình~~: đã xong. `services/transcriber`, tách tiếng ra WAV, và nút đổi giữa sheet và bản gốc ngay tại chỗ đang nghe.
6. ~~Sửa nốt, hợp âm, vạch nhịp, có hoàn tác~~: đã xong, làm trước bước 5 trong lúc chờ tài khoản Hugging Face.
