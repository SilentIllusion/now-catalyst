(function () {
    var details = [];
    var variables = producer.variables;

    details.push('=== Submitted Details ===');

    for (var name in variables) {
        if (!variables.hasOwnProperty(name)) {
            continue;
        }

        var variable = variables[name];

        if (!variable) {
            continue;
        }

        var label = variable.getLabel();
        var value = variable.getDisplayValue();

        // Skip blank answers
        if (!value) {
            continue;
        }

        details.push(label + ': ' + value);
    }

    current.description = details.join('\n');
})();