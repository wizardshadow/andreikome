<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function respond(int $status, array $payload) {
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function fail_request(string $message, int $status = 400) {
    respond($status, ['error' => $message]);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail_request('Метод не поддерживается', 405);
}

$host = strtolower(preg_replace('/:\d+$/', '', (string)($_SERVER['HTTP_HOST'] ?? '')));
foreach (['HTTP_ORIGIN', 'HTTP_REFERER'] as $source) {
    if (empty($_SERVER[$source])) continue;
    $sourceHost = strtolower((string)parse_url((string)$_SERVER[$source], PHP_URL_HOST));
    if ($sourceHost !== '' && $sourceHost !== $host) fail_request('Недопустимый источник запроса', 403);
}

$length = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($length > 32768) fail_request('Заявка слишком большая', 413);
$raw = file_get_contents('php://input');
$input = json_decode($raw ?: '', true);
if (!is_array($input)) fail_request('Некорректные данные');
if (!empty($input['company'])) fail_request('Не удалось отправить заявку');

$startedAt = (int)($input['startedAt'] ?? 0);
$elapsed = (int)round(microtime(true) * 1000) - $startedAt;
if ($startedAt < 1 || $elapsed < 800 || $elapsed > 7200000) {
    fail_request('Сессия формы устарела. Обновите страницу и повторите отправку.', 409);
}

$recordPath = dirname(__DIR__) . '/cms/published.json';
$defaultsPath = dirname(__DIR__) . '/content-defaults.js';
$publishedContent = null;
if (is_file($recordPath)) {
    $record = json_decode((string)file_get_contents($recordPath), true);
    if (is_array($record) && isset($record['content']) && is_array($record['content'])) $publishedContent = $record['content'];
}
$staticContent = null;
if (is_file($defaultsPath)) {
    $source = trim((string)file_get_contents($defaultsPath));
    $prefix = 'window.SITE_DEFAULTS=';
    if (substr($source, 0, strlen($prefix)) === $prefix) {
        $staticContent = json_decode(rtrim(substr($source, strlen($prefix)), ";\r\n "), true);
    }
}

$orderDefaults = [
    'recipientEmail' => 'info@andreiko.me',
    'questions' => []
];
$staticOrder = is_array($staticContent['order'] ?? null) ? $staticContent['order'] : [];
$publishedOrder = is_array($publishedContent['order'] ?? null) ? $publishedContent['order'] : [];
$order = array_merge($orderDefaults, $staticOrder, $publishedOrder);
if (!is_array($order['questions'] ?? null) || !$order['questions']) {
    $order['questions'] = is_array($staticOrder['questions'] ?? null) ? $staticOrder['questions'] : [];
}
$questions = is_array($order['questions'] ?? null) ? $order['questions'] : [];
$answers = is_array($input['answers'] ?? null) ? $input['answers'] : [];
if (!$questions || count($answers) !== count($questions)) fail_request('Ответьте на все вопросы');

$lines = ['Новая заявка с andreiko.me/order', 'Дата: ' . gmdate('c'), ''];
$searchable = [];
foreach ($questions as $index => $question) {
    $answer = is_array($answers[$index] ?? null) ? $answers[$index] : [];
    $questionId = (string)($question['id'] ?? '');
    if ((string)($answer['questionId'] ?? '') !== $questionId) {
        fail_request('Структура формы изменилась. Обновите страницу и заполните её снова.', 409);
    }
    $optionId = (string)($answer['optionId'] ?? '');
    $value = '';
    if ($optionId === 'other') {
        $value = trim((string)($answer['value'] ?? ''));
    } else {
        foreach ((array)($question['options'] ?? []) as $option) {
            if ((string)($option['id'] ?? '') === $optionId) {
                $value = trim((string)($option['label'] ?? ''));
                break;
            }
        }
    }
    $details = trim((string)($answer['details'] ?? ''));
    if ($value === '') fail_request('Выберите ответ на вопрос ' . ($index + 1));
    if (strlen($value) > 4000 || strlen($details) > 4000) fail_request('Ответ слишком длинный');
    if (!empty($question['detailsRequired']) && $details === '') fail_request('Заполните уточнение к вопросу ' . ($index + 1));
    $lines[] = ($index + 1) . '. ' . trim((string)($question['question'] ?? ''));
    $lines[] = 'Ответ: ' . $value;
    if ($details !== '') $lines[] = trim((string)($question['detailsLabel'] ?? 'Уточнение')) . ': ' . $details;
    $lines[] = '';
    $searchable[] = $value . ' ' . $details;
}

$recipient = trim((string)($order['recipientEmail'] ?? ''));
if (!filter_var($recipient, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $recipient)) fail_request('Получатель формы не настроен', 503);

$rateKey = hash('sha256', (string)($_SERVER['REMOTE_ADDR'] ?? 'unknown'));
$rateFile = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'andreiko-order-' . $rateKey;
$handle = @fopen($rateFile, 'c+');
if ($handle && flock($handle, LOCK_EX)) {
    $last = (int)trim((string)stream_get_contents($handle));
    if ($last && time() - $last < 15) {
        flock($handle, LOCK_UN);
        fclose($handle);
        fail_request('Подождите немного перед повторной отправкой.', 429);
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, (string)time());
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
}

$subject = '=?UTF-8?B?' . base64_encode('[ANDREIKO] Новая заявка') . '?=';
$fromHost = preg_replace('/[^a-z0-9.-]/i', '', $host) ?: 'andreiko.me';
$fromAddress = 'no-reply@' . $fromHost;
$headers = [
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: 8bit',
    'From: ANDREIKO <' . $fromAddress . '>',
    'Sender: ' . $fromAddress,
    'Return-Path: ' . $fromAddress,
    'Date: ' . date(DATE_RFC2822),
    'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $fromHost . '>',
    'X-Mailer: PHP/' . PHP_VERSION
];
if (preg_match('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', implode(' ', $searchable), $match)) {
    $headers[] = 'Reply-To: ' . $match[0];
}

$message = implode("\r\n", $lines);
$headerText = implode("\r\n", $headers);
$sent = @mail($recipient, $subject, $message, $headerText, '-f' . $fromAddress);
if (!$sent) $sent = @mail($recipient, $subject, $message, $headerText);
if (!$sent) {
    fail_request('Не удалось отправить заявку. Попробуйте ещё раз позже.', 502);
}

respond(200, ['ok' => true]);
