# file:// 설치 페이지의 Ollama 연결 진단

2026-09-10 확인.

## 확인한 원인

- `http://127.0.0.1:11434/api/version`은200, Ollama0.21.0. 모델 목록에 hermes3:8b 존재.
- Origin 없는 터미널 요청의 성공은 브라우저 연결 성공을 의미하지 않는다.
- `Origin: null`의 GET와 `/api/chat` OPTIONS는403이고 Access-Control-Allow-Origin이 없음.
- 실제 Chrome에서 file 설치 페이지의 북마클릿 링크를 클릭하고 설정을 열 수 있음. 모델 호출 없는 browser fetch에서도 같은 CORS 오류 재현.
- 사용자가 함께 제공한 unsafe file navigation 경고는 해당 재현에서는 발생하지 않음. 확인하지 못한 원인을 단정하지 않음.

## 적용 가능한 변경을 사전 검증

기존 사용자 서버를 변경하지 않고 같은 Ollama 실행파일을 임시 포트에서 실행했다. `OLLAMA_ORIGINS=null*`의 preflight는 다음과 같았다.

| Origin | 결과 |
| --- | --- |
| null |204, Access-Control-Allow-Origin:null |
| http://127.0.0.1:4173 |204, 해당 Origin 허용 |
| https://example.com |403, 허용 헤더 없음 |

Ollama0.21.0의 CORS 설정과 라이브러리 검증 코드를 대조했다. 단순 `null`은 허용 origin 형식 검증에 걸릴 수 있어 wildcard 지원 형식인 `null*`로 시험했다. 일반적인 브라우저가 opaque origin을 직렬화할 때의 null에 적용되는 패턴이다. 이 권한은 특정 파일 하나가 아니라 null 출처를 갖는 페이지들에 적용된다.

실행 예정 변경은 macOS 사용자 launch 환경의 OLLAMA_ORIGINS를 설정하고 Ollama 앱을 다시 시작하는 것이다. 기존 요청이 중단될 수 있다. 자동 승인 검토가 명시적인 사용자 승인 없이는 이 작업을 실행할 수 없다고 거부하여, 현재 서버 설정은 변경하지 않았고 사용자 승인을 요청했다.

승인 없이 완료한 코드 개선: file://에서 Ollama 연결이 실패하면 파일 출처(null)의 CORS 설정을 확인하도록 오류 문구를 구체화했다. 관련 테스트11개 통과, 배포 파일 재생성 완료.

진단 스크립트 `tests/ollama-browser-connection.mjs`는 기본적으로 추론 없이 browser 연결만 검사한다. `--test-model`은 실제 로컬 모델을1회 호출하므로 별도로 선택 실행한다. 수정 전 증거는 `build/qa/ollama-file-connection-before.json`.

## 사용자 승인 후 적용 결과

사용자의 “ollama 재시작” 승인 후 OLLAMA_ORIGINS=null*를 macOS 사용자 launch 환경에 적용했다. 일반 종료 요청은 취소 응답을 반환하고 앱 메뉴도 서버를 종료하지 않아, 기존 com.ollama.ollama launch 서비스를 재시작했다. 서버 PID800이68837로 교체됐다.

검증: Origin:null OPTIONS /api/chat은204와 Access-Control-Allow-Origin:null, 실제 hermes3:8b의 짧은 POST /api/chat은200과 동일 허용 헤더 및 모델 응답을 반환했다. 변경·검증 기록은 build/qa/ollama-cors-restart.json이다. 이 설정은 특정 파일 하나가 아닌 null 출처 페이지에 적용되며, 일반 웹사이트 Origin까지 허용하지 않는다.
