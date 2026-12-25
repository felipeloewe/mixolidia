<?php
declare(strict_types=1);

$target = "http://127.0.0.1:3100" . ($_SERVER["REQUEST_URI"] ?? "/");
$method = $_SERVER["REQUEST_METHOD"] ?? "GET";
$host = $_SERVER["HTTP_HOST"] ?? "mixolidia.cl";
$headers = [
    "Host: " . $host,
    "X-Forwarded-Host: " . $host,
    "X-Forwarded-Proto: https",
];
foreach ($_SERVER as $key => $value) {
    if (!str_starts_with($key, "HTTP_")) continue;
    $name = str_replace(" ", "-", ucwords(strtolower(str_replace("_", " ", substr($key, 5)))));
    if (in_array(strtolower($name), ["host", "connection", "content-length"], true)) continue;
    $headers[] = $name . ": " . $value;
}
if (!empty($_SERVER["CONTENT_TYPE"])) {
    $headers[] = "Content-Type: " . $_SERVER["CONTENT_TYPE"];
}

$body = null;
$contentType = $_SERVER["CONTENT_TYPE"] ?? "";
if (stripos($contentType, "multipart/form-data") === 0) {
    $boundary = "----Mixolidia" . bin2hex(random_bytes(8));
    $body = "";
    foreach ($_POST as $name => $value) {
        if (!is_string($value)) continue;
        $body .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"{$name}\"\r\n\r\n{$value}\r\n";
    }
    foreach ($_FILES as $name => $file) {
        if (!is_array($file) || ($file["error"] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) continue;
        $filename = str_replace(['"', "\r", "\n"], "", (string) $file["name"]);
        $type = (string) ($file["type"] ?: "application/octet-stream");
        $body .= "--{$boundary}\r\nContent-Disposition: form-data; name=\"{$name}\"; filename=\"{$filename}\"\r\n";
        $body .= "Content-Type: {$type}\r\n\r\n";
        $body .= file_get_contents((string) $file["tmp_name"]) . "\r\n";
    }
    $body .= "--{$boundary}--\r\n";
    $headers = array_values(array_filter($headers, fn($line) => !str_starts_with(strtolower($line), "content-type:")));
    $headers[] = "Content-Type: multipart/form-data; boundary={$boundary}";
} elseif ($method !== "GET" && $method !== "HEAD") {
    $body = file_get_contents("php://input");
}

$ch = curl_init($target);
curl_setopt($ch, CURLOPT_CUSTOMREQUEST, $method);
curl_setopt($ch, CURLOPT_HTTPHEADER, $headers);
curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
curl_setopt($ch, CURLOPT_HEADER, true);
curl_setopt($ch, CURLOPT_TIMEOUT, 120);
if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
$response = curl_exec($ch);
if ($response === false) {
    http_response_code(502);
    header("Content-Type: text/plain; charset=utf-8");
    echo "Mixolidia no está disponible en este momento.";
    exit;
}
$status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
$headerSize = (int) curl_getinfo($ch, CURLINFO_HEADER_SIZE);
$rawHeaders = substr($response, 0, $headerSize);
$payload = substr($response, $headerSize);
http_response_code($status);
foreach (explode("\r\n", $rawHeaders) as $line) {
    if ($line === "" || !str_contains($line, ":")) continue;
    [$name, $value] = explode(":", $line, 2);
    $lower = strtolower(trim($name));
    if (in_array($lower, ["transfer-encoding", "connection", "content-length"], true)) continue;
    header(trim($name) . ": " . trim($value), false);
}
if ($method !== "HEAD") echo $payload;
